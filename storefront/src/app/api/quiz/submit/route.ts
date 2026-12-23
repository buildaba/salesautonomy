import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/tenant-auth";
import { signQuizToken } from "@/lib/quiz-token";
import {
  enforcePublicRateLimit,
  sanitizeAlertText,
  sanitizeSafeHttpUrl,
  shortSha256,
  verifyTurnstileRequest,
} from "@/lib/security-guard";

export const dynamic = "force-dynamic";

const QuizSubmitSchema = z.object({
  contactName: z.string().trim().min(1, "Enter your name.").max(120),
  contactEmail: z.string().trim().email("Enter a valid work email.").max(200),
  companyWebsite: z.string().trim().min(2, "Enter your company website.").max(200),
  model: z.enum(["advisory", "consulting", "b2b_team", "other"]),
  modelLabel: z.string().trim().max(120).optional().default(""),
  leak: z.enum(["referrals_only", "homepage_ads", "rented_outbound", "low_show_rate"]),
  leakLabel: z.string().trim().max(140).optional().default(""),
  revenueBand: z.enum(["under_25k", "25k_100k", "100k_500k", "500k_plus"]),
  revenueLabel: z.string().trim().max(60).optional().default(""),
  timeline: z.enum(["immediate", "quarter", "researching"]),
  offerHint: z.string().trim().max(80).optional().default(""),
  sessionId: z
    .string()
    .trim()
    .regex(/^ses_[A-Za-z0-9_-]{6,48}$/)
    .optional(),
  attribution: z
    .object({
      utm_source: z.string().trim().max(120).optional(),
      utm_medium: z.string().trim().max(120).optional(),
      utm_campaign: z.string().trim().max(120).optional(),
      utm_content: z.string().trim().max(120).optional(),
      campaign_id: z.string().trim().max(120).optional(),
      adset_id: z.string().trim().max(120).optional(),
      ad_id: z.string().trim().max(120).optional(),
      ref: z.string().trim().max(80).optional(),
    })
    .optional()
    .default({}),
});

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function extractDomainLabel(website: string): string {
  return website
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split("/")[0];
}

async function sendFounderQuizAlert(payload: {
  requestId: string;
  contactName: string;
  contactEmail: string;
  website: string;
  modelLabel: string;
  leakLabel: string;
  revenueLabel: string;
  timeline: string;
  qualified: boolean;
  recommendedOffer: string;
}): Promise<void> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey || resendKey.startsWith("re_mock")) return;

  const toEmail = process.env.FOUNDER_ALERT_EMAIL || "hello@salesautonomy.com";
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || "Sales Autonomy <hello@salesautonomy.com>";
  const fitTag = payload.qualified ? "QUALIFIED" : "SALVAGE";
  const subject = `[Fit Check · ${fitTag}] ${extractDomainLabel(payload.website)} (${payload.revenueLabel})`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:600px;color:#1e1c1a;line-height:1.55;">
      <p style="font-size:12px;color:#945b3a;font-weight:600;margin:0 0 8px;">ADAPTIVE FIT CHECK · ${escapeHtml(fitTag)}</p>
      <h2 style="margin:0 0 14px;font-size:22px;">${escapeHtml(payload.contactName)} (${escapeHtml(extractDomainLabel(payload.website))})</h2>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:5px 0;color:#5a564f;width:150px;">Work Email</td><td style="padding:5px 0;"><strong>${escapeHtml(payload.contactEmail)}</strong></td></tr>
        <tr><td style="padding:5px 0;color:#5a564f;">Website</td><td style="padding:5px 0;">${escapeHtml(payload.website)}</td></tr>
        <tr><td style="padding:5px 0;color:#5a564f;">Model</td><td style="padding:5px 0;">${escapeHtml(payload.modelLabel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5a564f;">Main Leak</td><td style="padding:5px 0;">${escapeHtml(payload.leakLabel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5a564f;">Revenue</td><td style="padding:5px 0;"><strong>${escapeHtml(payload.revenueLabel)}</strong></td></tr>
        <tr><td style="padding:5px 0;color:#5a564f;">Timeline</td><td style="padding:5px 0;">${escapeHtml(payload.timeline)}</td></tr>
        <tr><td style="padding:5px 0;color:#5a564f;">Recommended</td><td style="padding:5px 0;">${escapeHtml(payload.recommendedOffer)}</td></tr>
        <tr><td style="padding:5px 0;color:#5a564f;">Ref ID</td><td style="padding:5px 0;font-family:monospace;">${escapeHtml(payload.requestId)}</td></tr>
      </table>
    </div>
  `;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: payload.contactEmail,
        subject: sanitizeAlertText(subject, 160),
        html,
      }),
    });
  } catch {
    // non-fatal
  }
}

export async function POST(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, "quiz_submit", 8, 15 * 60_000);
  if (!rl.ok) return rl.response;

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Send a valid JSON payload." },
      { status: 400 },
    );
  }

  const parsed = QuizSubmitSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Check the required fields." },
      { status: 400 },
    );
  }

  const turnstile = await verifyTurnstileRequest({
    req,
    body: rawBody as Record<string, unknown>,
    expectedAction: "quiz_submit",
  });
  if (!turnstile.ok) return turnstile.response;

  const d = parsed.data;
  const safeWebsite = sanitizeSafeHttpUrl(d.companyWebsite) || "";
  const companyLabel = extractDomainLabel(safeWebsite || d.companyWebsite) || d.contactName;
  const submittedAt = new Date().toISOString();

  // Split-Pixel Qualification Gate: >=$25k/mo AND active intent (not "researching")
  const qualified = d.revenueBand !== "under_25k" && d.timeline !== "researching";
  const recommendedOffer: "acquisition-engine" | "full-revenue-engine" =
    d.offerHint === "full-revenue-engine" ||
    d.revenueBand === "500k_plus" ||
    (d.model === "b2b_team" && d.revenueBand === "100k_500k")
      ? "full-revenue-engine"
      : "acquisition-engine";

  let leadId: string | null = null;
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data: inserted } = await admin
        .from("leads")
        .insert([
          {
            company_name: companyLabel,
            contact_email: d.contactEmail.toLowerCase(),
            website_url: safeWebsite,
            source: "salesautonomy_adaptive_quiz",
            status: qualified ? "qualified" : "nurture",
            next_action: qualified
              ? `Qualified (${d.revenueLabel}) — awaiting 72h Cal.com booking`
              : `Unqualified/salvage (${d.revenueLabel}) — sent Playbook (no Meta pixel)`,
            notes: [
              `Name: ${d.contactName}`,
              `Model: ${d.modelLabel || d.model}`,
              `Leak: ${d.leakLabel || d.leak}`,
              `Revenue: ${d.revenueLabel || d.revenueBand}`,
              `Timeline: ${d.timeline}`,
              `Recommended: ${recommendedOffer}`,
              d.attribution.campaign_id ? `Meta Campaign: ${d.attribution.campaign_id}` : null,
              d.attribution.ad_id ? `Meta Ad: ${d.attribution.ad_id}` : null,
            ]
              .filter(Boolean)
              .join("\n"),
            metadata: {
              contact_name: d.contactName,
              model: d.model,
              leak: d.leak,
              revenue_band: d.revenueBand,
              timeline: d.timeline,
              qualified,
              recommended_offer: recommendedOffer,
              attribution: d.attribution,
              submitted_at: submittedAt,
            },
          },
        ])
        .select("id")
        .single();

      if (inserted?.id) {
        leadId = String(inserted.id);
      }

      // Best-effort write into closed-won attribution warehouse (if migration applied)
      await admin.from("funnel_attribution_events").insert([
        {
          client_id: "salesautonomy_self",
          session_id: d.sessionId || leadId || shortSha256(`${d.contactEmail}:${submittedAt}`),
          event_type: qualified ? "qualified_thank_you" : "unqualified_console",
          qualified,
          pixel_fired: qualified,
          campaign_id: d.attribution.campaign_id || null,
          adset_id: d.attribution.adset_id || null,
          ad_id: d.attribution.ad_id || null,
          utm_source: d.attribution.utm_source || null,
          utm_medium: d.attribution.utm_medium || null,
          utm_campaign: d.attribution.utm_campaign || null,
          utm_content: d.attribution.utm_content || null,
          metadata: {
            model: d.model,
            leak: d.leak,
            revenue_band: d.revenueBand,
            recommended_offer: recommendedOffer,
          },
        },
      ]);
    } catch {
      // Non-fatal if warehouse migration not yet applied
    }
  }

  const requestId = leadId
    ? `qz_${shortSha256(leadId)}`
    : `qz_${shortSha256(`${d.contactEmail}:${submittedAt}`)}`;

  // Non-PII structured operational log
  console.log(
    JSON.stringify({
      event: "adaptive_quiz_submit",
      request_id: requestId,
      qualified,
      recommended_offer: recommendedOffer,
      revenue_band: d.revenueBand,
      timeline: d.timeline,
      submitted_at: submittedAt,
    }),
  );

  void sendFounderQuizAlert({
    requestId,
    contactName: d.contactName,
    contactEmail: d.contactEmail,
    website: safeWebsite || d.companyWebsite,
    modelLabel: d.modelLabel || d.model,
    leakLabel: d.leakLabel || d.leak,
    revenueLabel: d.revenueLabel || d.revenueBand,
    timeline: d.timeline,
    qualified,
    recommendedOffer,
  });

  const signedToken = signQuizToken({
    rid: requestId,
    qualified,
    name: d.contactName,
    email: d.contactEmail.toLowerCase(),
    website: safeWebsite || d.companyWebsite,
    model: d.modelLabel || d.model,
    leak: d.leakLabel || d.leak,
    revenueBand: d.revenueLabel || d.revenueBand,
    timeline: d.timeline,
    recommendedOffer,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  });

  const redirectPath = qualified
    ? `/start/book?token=${encodeURIComponent(signedToken)}`
    : `/start/resources`;

  return NextResponse.json(
    {
      ok: true,
      requestId,
      qualified,
      recommendedOffer,
      redirectPath,
    },
    { status: 201 },
  );
}
