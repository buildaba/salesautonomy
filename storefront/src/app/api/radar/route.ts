import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/tenant-auth";
import {
  checkBoundedRateLimit,
  getRestrictedCorsHeaders,
  getTrustedClientIp,
} from "@/lib/security-guard";

export const dynamic = "force-dynamic";

const ALLOWED_ORIGINS = new Set([
  "https://www.salesautonomy.com",
  "https://salesautonomy.com",
]);

const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|linkedinbot|twitterbot|whatsapp|slackbot|discordbot|telegrambot|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|datadog|newrelic|ahrefs|semrush|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|oai-searchbot|perplexitybot|curl\/|wget\/|python-requests|go-http-client|axios\//i;

const RadarPayloadSchema = z.object({
  eventType: z.enum(["pageview", "cta_click", "quiz_step", "outbound_click"]),
  path: z.string().trim().min(1).max(200),
  eventName: z.string().trim().max(100).optional(),
  sessionId: z
    .string()
    .trim()
    .regex(/^ses_[A-Za-z0-9_-]{6,48}$/)
    .optional(),
  referrerHost: z.string().trim().max(140).optional(),
  viewportW: z.number().int().min(0).max(10000).optional(),
  viewportH: z.number().int().min(0).max(10000).optional(),
  attribution: z
    .object({
      utm_source: z.string().trim().max(120).optional(),
      utm_medium: z.string().trim().max(120).optional(),
      utm_campaign: z.string().trim().max(120).optional(),
      utm_content: z.string().trim().max(120).optional(),
      utm_term: z.string().trim().max(120).optional(),
      ref: z.string().trim().max(80).optional(),
      campaign_id: z.string().trim().max(120).optional(),
      adset_id: z.string().trim().max(120).optional(),
      ad_id: z.string().trim().max(120).optional(),
    })
    .optional()
    .default({}),
  metadata: z
    .record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean()]))
    .optional()
    .default({}),
});

function isAllowedOrigin(req: NextRequest): boolean {
  const isProd = process.env.NODE_ENV === "production";
  const origin = req.headers.get("origin")?.trim();
  const referer = req.headers.get("referer")?.trim();
  const candidate = origin || referer;

  if (!candidate) {
    // Require Origin or Referer in production to stop blind off-site beacon spam
    return !isProd;
  }

  try {
    const parsed = new URL(candidate);
    if (ALLOWED_ORIGINS.has(parsed.origin)) return true;
    if (!isProd && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function sanitizePath(rawPath: string): string {
  const clean = rawPath.split("?")[0].split("#")[0].trim();
  const normalized = clean.startsWith("/") ? clean : `/${clean}`;
  // Never store long signed HMAC tokens in traffic logs
  if (normalized.startsWith("/brief/")) {
    const slug = normalized.slice("/brief/".length);
    if (slug.length > 28) return "/brief/[signed]";
  }
  if (normalized.startsWith("/connect/")) {
    return "/connect/[signed]";
  }
  return normalized.slice(0, 160) || "/";
}

function sanitizeReferrerHost(rawHost?: string): string {
  if (!rawHost) return "direct";
  const cleaned = rawHost
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .replace(/[^a-z0-9.-]/g, "")
    .slice(0, 120);
  if (!cleaned || cleaned === "salesautonomy.com" || cleaned === "localhost") {
    return "direct";
  }
  return cleaned;
}

function classifyDeviceAndBrowser(ua: string): {
  deviceType: "desktop" | "mobile" | "tablet" | "bot";
  browser: string;
  isBot: boolean;
} {
  if (!ua || BOT_UA_RE.test(ua)) {
    return { deviceType: "bot", browser: "Bot", isBot: true };
  }
  let deviceType: "desktop" | "mobile" | "tablet" = "desktop";
  if (/ipad|tablet|playbook|silk/i.test(ua)) {
    deviceType = "tablet";
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile/i.test(ua)) {
    deviceType = "mobile";
  }

  let browser = "Other";
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/opr\/|opera/i.test(ua)) browser = "Opera";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  else if (/chrome|crios/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua)) browser = "Safari";

  return { deviceType, browser, isBot: false };
}

/**
 * Daily rotating salted HMAC-SHA256 visitor hash.
 * Counts unique daily visitors cleanly while making IP reversal and cross-day
 * tracking mathematically impossible. Zero raw IPs are ever stored.
 */
function buildDailyVisitorHash(ip: string, ua: string): string {
  const secret =
    process.env.SA_VAULT_MASTER_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "sa-radar-local-salt";
  const utcDay = new Date().toISOString().slice(0, 10);
  return crypto
    .createHmac("sha256", secret)
    .update(`${utcDay}|${ip}|${ua.slice(0, 160)}`, "utf8")
    .digest("hex")
    .slice(0, 24);
}

function decodeGeoHeader(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw).trim().slice(0, 80) || null;
  } catch {
    return raw.trim().slice(0, 80) || null;
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getRestrictedCorsHeaders(req),
  });
}

export async function POST(req: NextRequest) {
  const corsHeaders = getRestrictedCorsHeaders(req, { "Cache-Control": "no-store" });

  if (!isAllowedOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Origin not permitted." }, { status: 403, headers: corsHeaders });
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > 4096) {
    return NextResponse.json({ ok: false, error: "Payload too large." }, { status: 413, headers: corsHeaders });
  }

  const ip = getTrustedClientIp(req);
  const rl = checkBoundedRateLimit({
    key: `traffic_radar:${ip}`,
    limit: 120,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return new NextResponse(null, {
      status: 429,
      headers: {
        ...corsHeaders,
        "Retry-After": String(rl.retryAfterSeconds),
      },
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400, headers: corsHeaders });
  }

  const parsed = RadarPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid beacon payload." }, { status: 400, headers: corsHeaders });
  }

  const ua = req.headers.get("user-agent") || "";
  const { deviceType, browser, isBot } = classifyDeviceAndBrowser(ua);

  // Drop automated crawler/scanner beacons silently so human dashboards stay clean
  if (isBot) {
    return new NextResponse(null, { status: 204, headers: corsHeaders });
  }

  const d = parsed.data;
  const cleanPath = sanitizePath(d.path);
  const cleanReferrer = sanitizeReferrerHost(d.referrerHost);
  const visitorHash = buildDailyVisitorHash(ip, ua);
  const sessionId = d.sessionId || `ses_${visitorHash.slice(0, 16)}`;

  const country = req.headers.get("cf-ipcountry")?.trim().toUpperCase().slice(0, 4) || null;
  const region = decodeGeoHeader(req.headers.get("cf-region") || req.headers.get("cf-region-code"));
  const city = decodeGeoHeader(req.headers.get("cf-ipcity"));
  const host = (req.headers.get("host") || "www.salesautonomy.com").split(":")[0].slice(0, 100);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from("site_traffic_events").insert([
        {
          site_host: host,
          event_type: d.eventType,
          path: cleanPath,
          event_name: d.eventName || null,
          visitor_hash: visitorHash,
          session_id: sessionId,
          referrer_host: cleanReferrer,
          utm_source: d.attribution.utm_source || null,
          utm_medium: d.attribution.utm_medium || null,
          utm_campaign: d.attribution.utm_campaign || null,
          utm_content: d.attribution.utm_content || null,
          utm_term: d.attribution.utm_term || null,
          ref_code: d.attribution.ref || null,
          campaign_id: d.attribution.campaign_id || null,
          adset_id: d.attribution.adset_id || null,
          ad_id: d.attribution.ad_id || null,
          device_type: deviceType,
          browser,
          country,
          region,
          city,
          viewport_w: d.viewportW ?? null,
          viewport_h: d.viewportH ?? null,
          is_bot: false,
          metadata: d.metadata,
        },
      ]);

      // Mirror top-of-funnel /start views & quiz steps into the Closed-Won Attribution Warehouse
      if (
        (d.eventType === "pageview" && (cleanPath === "/" || cleanPath === "/start" || cleanPath === "/pricing")) ||
        d.eventType === "quiz_step"
      ) {
        await admin.from("funnel_attribution_events").insert([
          {
            client_id: "salesautonomy_self",
            session_id: sessionId,
            event_type: d.eventType === "quiz_step" ? "quiz_step" : "landing_view",
            qualified: false,
            pixel_fired: false,
            campaign_id: d.attribution.campaign_id || null,
            adset_id: d.attribution.adset_id || null,
            ad_id: d.attribution.ad_id || null,
            utm_source: d.attribution.utm_source || cleanReferrer,
            utm_medium: d.attribution.utm_medium || null,
            utm_campaign: d.attribution.utm_campaign || null,
            utm_content: d.attribution.utm_content || null,
            metadata: {
              path: cleanPath,
              step: d.eventName || undefined,
              device_type: deviceType,
              country: country || undefined,
            },
          },
        ]);
      }
    } catch {
      // Never fail user requests on telemetry write errors
    }
  }

  return new NextResponse(null, { status: 204, headers: corsHeaders });
}
