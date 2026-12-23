import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/tenant-auth";
import {
  verifyCalcomWebhookSignature,
  verifyQuizToken,
} from "@/lib/quiz-token";
import {
  enforcePublicRateLimit,
  sanitizeAlertText,
  shortSha256,
} from "@/lib/security-guard";

export const dynamic = "force-dynamic";

const ClientConfirmSchema = z.object({
  token: z.string().trim().min(10).max(4096),
  commitmentScore: z.number().int().min(1).max(10).optional().default(9),
  bookingUid: z.string().trim().max(120).nullable().optional(),
});

// Simple bounded in-memory dedupe so double-clicks / webhook + client fires send only 1 email
const sentReplyYesKeys = new Set<string>();

async function scheduleReplyYesShowUpEmail(params: {
  dedupeKey: string;
  attendeeName: string;
  attendeeEmail: string;
  website?: string;
}): Promise<{ sent: boolean; reason?: string }> {
  if (sentReplyYesKeys.has(params.dedupeKey)) {
    return { sent: false, reason: "already_scheduled" };
  }
  if (sentReplyYesKeys.size > 2000) {
    sentReplyYesKeys.clear();
  }
  sentReplyYesKeys.add(params.dedupeKey);

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey || resendKey.startsWith("re_mock")) {
    return { sent: false, reason: "resend_not_configured" };
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL || "Sales Autonomy <hello@salesautonomy.com>";
  const firstName = params.attendeeName.trim().split(/\s+/)[0] || "there";
  const scheduledAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const plainText = [
    `Hi ${firstName},`,
    "",
    `Saw your 25-minute working session come through${params.website ? ` for ${params.website}` : ""}.`,
    "",
    "I am reviewing your site and current funnel ahead of our call so we skip small talk and jump straight into your numbers.",
    "",
    'Quick check: can you reply "Yes" so I know you saw the calendar invite and plan to make it live?',
    "",
    "Best,",
    "Sales Autonomy",
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(4500),
      body: JSON.stringify({
        from: fromEmail,
        to: [params.attendeeEmail],
        reply_to: "hello@salesautonomy.com",
        subject: sanitizeAlertText(`Quick check before our call, ${firstName}`, 120),
        text: plainText,
        scheduled_at: scheduledAt,
      }),
    });
    return { sent: res.ok, reason: res.ok ? "scheduled_5m" : `http_${res.status}` };
  } catch {
    return { sent: false, reason: "network_error" };
  }
}

export async function POST(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, "quiz_booked", 20, 15 * 60_000);
  if (!rl.ok) return rl.response;

  const rawText = await req.text();
  const calSig = req.headers.get("x-cal-signature-256");

  // Path A: Signed Cal.com Webhook (`BOOKING_CREATED`)
  if (calSig) {
    if (!verifyCalcomWebhookSignature(rawText, calSig)) {
      return NextResponse.json({ ok: false, error: "Invalid webhook signature." }, { status: 401 });
    }

    let hookBody: {
      triggerEvent?: string;
      payload?: {
        uid?: string;
        attendees?: Array<{ name?: string; email?: string }>;
      };
    };
    try {
      hookBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ ok: false, error: "Malformed webhook payload." }, { status: 400 });
    }

    if (hookBody.triggerEvent !== "BOOKING_CREATED") {
      return NextResponse.json({ ok: true, ignored: hookBody.triggerEvent || "unknown" });
    }

    const attendee = hookBody.payload?.attendees?.[0];
    const attendeeEmail = attendee?.email?.trim().toLowerCase() || "";
    const attendeeName = attendee?.name?.trim() || "Founder";
    const bookingUid = hookBody.payload?.uid?.trim() || shortSha256(`${attendeeEmail}:${Date.now()}`);

    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        await admin.from("funnel_attribution_events").insert([
          {
            client_id: "salesautonomy_self",
            session_id: bookingUid,
            event_type: "call_booked",
            qualified: true,
            pixel_fired: true,
            metadata: { source: "calcom_webhook" },
          },
        ]);
      } catch {
        // non-fatal
      }
    }

    if (attendeeEmail) {
      await scheduleReplyYesShowUpEmail({
        dedupeKey: `cal_${shortSha256(attendeeEmail)}`,
        attendeeName,
        attendeeEmail,
      });
    }

    return NextResponse.json({ ok: true, source: "calcom_webhook" });
  }

  // Path B: Signed Client Confirmation from `/start/book`
  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ ok: false, error: "Send valid JSON." }, { status: 400 });
  }

  const parsed = ClientConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid booking payload." }, { status: 400 });
  }

  const verified = verifyQuizToken(parsed.data.token);
  if (!verified || !verified.qualified) {
    return NextResponse.json({ ok: false, error: "Invalid or expired qualification token." }, { status: 403 });
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from("funnel_attribution_events").insert([
        {
          client_id: "salesautonomy_self",
          session_id: verified.rid,
          event_type: "call_booked",
          qualified: true,
          pixel_fired: true,
          metadata: {
            commitment_score: parsed.data.commitmentScore,
            booking_uid: parsed.data.bookingUid || null,
            recommended_offer: verified.recommendedOffer,
          },
        },
      ]);
    } catch {
      // non-fatal
    }
  }

  const emailResult = await scheduleReplyYesShowUpEmail({
    dedupeKey: `rid_${verified.rid}`,
    attendeeName: verified.name,
    attendeeEmail: verified.email,
    website: verified.website,
  });

  console.log(
    JSON.stringify({
      event: "qualified_call_booked",
      rid: verified.rid,
      commitment_score: parsed.data.commitmentScore,
      reply_yes_email: emailResult.reason || "ok",
    }),
  );

  return NextResponse.json({ ok: true, rid: verified.rid, replyYesEmail: emailResult.sent });
}
