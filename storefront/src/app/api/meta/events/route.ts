import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  enforcePublicRateLimit,
  getRestrictedCorsHeaders,
  getTrustedClientIp,
  sanitizeSafeHttpUrl,
} from "@/lib/security-guard";

export const dynamic = "force-dynamic";

const PIXEL_ID_RE = /^\d{5,25}$/;

const MetaEventSchema = z.object({
  eventName: z.enum(["PageView", "ViewContent", "InitiateCheckout", "Lead", "Schedule", "Purchase"]),
  eventId: z.string().trim().min(1).max(128),
  value: z.number().min(0).max(10_000_000).optional(),
  currency: z.string().trim().length(3).optional(),
  contentName: z.string().trim().max(200).optional(),
  email: z.string().trim().email().max(254).optional(),
  externalId: z.string().trim().max(128).optional(),
  eventSourceUrl: z.string().trim().max(1000).optional(),
});

function sha256Normalized(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase(), "utf8").digest("hex");
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getRestrictedCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const cors = getRestrictedCorsHeaders(req);

  // Honor Global Privacy Control immediately before doing any tracking work
  if (req.headers.get("sec-gpc")?.trim() === "1") {
    return NextResponse.json(
      { ok: true, skipped: "gpc_honored" },
      { status: 200, headers: cors },
    );
  }

  // Honor first-party browser opt-out cookie on the server side as well
  if (req.cookies.get("sa_privacy_opt_out")?.value === "1") {
    return NextResponse.json(
      { ok: true, skipped: "opt_out_honored" },
      { status: 200, headers: cors },
    );
  }

  const rl = await enforcePublicRateLimit(req, "meta_events", 60, 60_000, undefined, cors);
  if (!rl.ok) return rl.response;

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Send a valid JSON event payload." },
      { status: 400, headers: cors },
    );
  }

  const parsed = MetaEventSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Invalid event fields." },
      { status: 400, headers: cors },
    );
  }

  const data = parsed.data;
  const pixelId = (process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID || "").trim();
  const accessToken = (process.env.META_CAPI_ACCESS_TOKEN || "").trim();

  if (!accessToken || !PIXEL_ID_RE.test(pixelId)) {
    return NextResponse.json(
      { ok: true, mode: "dry_run", event_id: data.eventId },
      { status: 200, headers: cors },
    );
  }

  const fbc = req.cookies.get("_fbc")?.value?.trim() || undefined;
  const fbp = req.cookies.get("_fbp")?.value?.trim() || undefined;
  const clientIp = getTrustedClientIp(req);
  const userAgent = req.headers.get("user-agent")?.trim() || undefined;
  const safeSourceUrl = sanitizeSafeHttpUrl(data.eventSourceUrl);

  const userData: Record<string, unknown> = {};
  if (clientIp && clientIp !== "local") userData.client_ip_address = clientIp;
  if (userAgent) userData.client_user_agent = userAgent;
  if (fbc) userData.fbc = fbc;
  if (fbp) userData.fbp = fbp;
  if (data.email) userData.em = [sha256Normalized(data.email)];
  if (data.externalId) userData.external_id = [sha256Normalized(data.externalId)];

  const customData: Record<string, unknown> = {};
  if (typeof data.value === "number") {
    customData.value = data.value;
    customData.currency = (data.currency || "USD").toUpperCase();
  } else if (data.currency) {
    customData.currency = data.currency.toUpperCase();
  }
  if (data.contentName) {
    customData.content_name = data.contentName;
  }

  const capiEvent: Record<string, unknown> = {
    event_name: data.eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: data.eventId,
    action_source: "website",
    user_data: userData,
  };
  if (safeSourceUrl) capiEvent.event_source_url = safeSourceUrl;
  if (Object.keys(customData).length > 0) capiEvent.custom_data = customData;

  const capiBody: Record<string, unknown> = {
    data: [capiEvent],
    access_token: accessToken,
  };

  const testEventCode = process.env.META_TEST_EVENT_CODE?.trim();
  if (testEventCode) {
    capiBody.test_event_code = testEventCode;
  }

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${pixelId}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify(capiBody),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, mode: "upstream_error", event_id: data.eventId },
        { status: 502, headers: cors },
      );
    }

    const result = (await res.json().catch(() => ({}))) as { events_received?: number };
    return NextResponse.json(
      {
        ok: true,
        mode: "live",
        event_id: data.eventId,
        events_received: result.events_received ?? 1,
      },
      { status: 200, headers: cors },
    );
  } catch {
    return NextResponse.json(
      { ok: false, mode: "network_error", event_id: data.eventId },
      { status: 502, headers: cors },
    );
  }
}
