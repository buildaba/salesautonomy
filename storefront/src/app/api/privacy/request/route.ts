import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizeRootDomain } from '@/lib/crypto-vault';
import { getSupabaseAdmin } from '@/lib/tenant-auth';
import {
  enforcePublicRateLimit,
  verifyTurnstileRequest,
} from '@/lib/security-guard';

export const dynamic = 'force-dynamic';

const PrivacyRequestSchema = z.object({
  contactName: z.string().trim().max(120).optional().default(''),
  contactEmail: z.string().trim().email('Please enter a valid email address.').max(200),
  companyWebsite: z.string().trim().max(200).optional().default(''),
  requestType: z.string().trim().min(1).max(160),
  details: z.string().trim().max(2500).optional().default(''),
});

type CanonicalRequestType =
  | 'domain_suppression'
  | 'domain_correction'
  | 'inquiry_deletion'
  | 'ccpa_drop_inquiry'
  | 'dpa_request';

function mapRequestType(raw: string): CanonicalRequestType {
  const lower = raw.toLowerCase();
  if (lower.includes('dpa') || lower.includes('data processing')) return 'dpa_request';
  if (lower.includes('delete') && lower.includes('inquiry')) return 'inquiry_deletion';
  if (lower.includes('ccpa') || lower.includes('drop') || lower.includes('california')) {
    return 'ccpa_drop_inquiry';
  }
  if (lower.includes('correct') && !lower.includes('remove') && !lower.includes('suppress')) {
    return 'domain_correction';
  }
  return 'domain_suppression';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hashEmailSha256(email: string): string {
  return crypto
    .createHash('sha256')
    .update(email.trim().toLowerCase(), 'utf8')
    .digest('hex');
}

async function sendPrivacyAlertEmail(payload: {
  requestId: string;
  canonicalType: CanonicalRequestType;
  requestLabel: string;
  rootDomain: string | null;
  replyToEmail: string;
  contactName: string;
  details: string;
  autoSuppressed: boolean;
}): Promise<boolean> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey || resendKey.startsWith('re_mock')) {
    return false;
  }

  const toEmail =
    process.env.PRIVACY_ALERT_EMAIL ||
    process.env.FOUNDER_ALERT_EMAIL ||
    'privacy@salesautonomy.com';
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Sales Autonomy Privacy <privacy@salesautonomy.com>';

  const subject = `[Privacy DSR · ${payload.canonicalType}] ${payload.rootDomain || payload.requestId}`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: payload.replyToEmail,
        subject,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; color: #141413; line-height: 1.55;">
            <p style="font-size: 12px; color: #2e6f40; font-weight: 600; margin: 0 0 8px;">PRIVACY &amp; SUPPRESSION REQUEST (2-BUSINESS-DAY SLA)</p>
            <h2 style="margin: 0 0 14px; font-size: 20px;">${escapeHtml(payload.requestLabel)}</h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 16px;">
              <tr><td style="padding: 5px 0; color: #5c5852; width: 150px;">Request ID</td><td style="padding: 5px 0; font-family: monospace;">${escapeHtml(payload.requestId)}</td></tr>
              <tr><td style="padding: 5px 0; color: #5c5852;">Type</td><td style="padding: 5px 0;"><strong>${escapeHtml(payload.canonicalType)}</strong></td></tr>
              <tr><td style="padding: 5px 0; color: #5c5852;">Company Domain</td><td style="padding: 5px 0;"><strong>${escapeHtml(payload.rootDomain || 'N/A')}</strong></td></tr>
              <tr><td style="padding: 5px 0; color: #5c5852;">Auto-Suppressed</td><td style="padding: 5px 0;">${payload.autoSuppressed ? 'Yes — added to domain_suppressions' : 'Manual review required'}</td></tr>
              <tr><td style="padding: 5px 0; color: #5c5852;">Requester</td><td style="padding: 5px 0;">${escapeHtml(payload.contactName || 'Not provided')} (${escapeHtml(payload.replyToEmail)})</td></tr>
            </table>
            ${payload.details ? `<div style="background: #faf9f5; border: 1px solid #e5e2d9; border-radius: 10px; padding: 14px; font-size: 14px; white-space: pre-wrap;">${escapeHtml(payload.details)}</div>` : ''}
          </div>
        `,
      }),
    });

    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, 'privacy_request', 5, 15 * 60_000);
  if (!rl.ok) return rl.response;

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Send a valid JSON payload.' },
      { status: 400 },
    );
  }

  const parsed = PrivacyRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || 'Check the required fields.' },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const canonicalType = mapRequestType(data.requestType);
  const rootDomain = normalizeRootDomain(data.companyWebsite);

  if (
    (canonicalType === 'domain_suppression' || canonicalType === 'domain_correction') &&
    !rootDomain
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Enter a valid corporate domain (for example, yourcompany.com) to suppress or correct it.',
      },
      { status: 400 },
    );
  }

  if (rootDomain) {
    const domRl = await enforcePublicRateLimit(req, 'privacy_domain', 2, 60 * 60_000, rootDomain);
    if (!domRl.ok) return domRl.response;
  }

  const turnstile = await verifyTurnstileRequest({
    req,
    body: rawBody as Record<string, unknown>,
    expectedAction: 'privacy_request',
  });
  if (!turnstile.ok) return turnstile.response;

  const emailSha256 = hashEmailSha256(data.contactEmail);
  const receivedAt = new Date().toISOString();
  let requestId: string | null = null;
  let savedToDb = false;
  // Security guardrail: never auto-promote unverified anonymous POST requests directly
  // into active `domain_suppressions` (prevents competitor/third-party suppression poisoning).
  // Every request is durably queued in `privacy_requests` for domain verification within 2 business days.
  const autoSuppressed = false;

  const admin = getSupabaseAdmin();
  if (admin) {
    const { data: inserted, error: insertErr } = await admin
      .from('privacy_requests')
      .insert([
        {
          request_type: canonicalType,
          root_domain: rootDomain,
          requester_email_sha256: emailSha256,
          details: data.details || null,
          status: 'received',
          received_at: receivedAt,
        },
      ])
      .select('id')
      .single();

    if (!insertErr && inserted?.id) {
      requestId = String(inserted.id);
      savedToDb = true;
    } else if (insertErr) {
      console.error('[privacy-request] Supabase insert failed:', insertErr.message);
    }
  }

  const effectiveId = requestId || `dsr_${crypto.randomUUID()}`;

  const emailSent = await sendPrivacyAlertEmail({
    requestId: effectiveId,
    canonicalType,
    requestLabel: data.requestType,
    rootDomain,
    replyToEmail: data.contactEmail,
    contactName: data.contactName,
    details: data.details,
    autoSuppressed,
  });

  // Fail-closed: NEVER return a green confirmation if neither durable DB logging nor email delivery succeeded.
  if (!savedToDb && !emailSent) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'We could not record your request right now. Email privacy@salesautonomy.com directly and we will process it within 2 business days.',
      },
      { status: 503 },
    );
  }

  // Non-PII operational audit event only (never log requester name or plaintext email)
  console.log(
    JSON.stringify({
      event: 'privacy_request_logged',
      request_id: effectiveId,
      request_type: canonicalType,
      root_domain: rootDomain,
      saved_to_db: savedToDb,
      auto_suppressed: autoSuppressed,
      email_alert_sent: emailSent,
      received_at: receivedAt,
    }),
  );

  return NextResponse.json(
    {
      ok: true,
      requestId: effectiveId,
      requestType: canonicalType,
      rootDomain,
      autoSuppressed,
      savedToDb,
      emailAlertSent: emailSent,
      slaBusinessDays: 2,
    },
    { status: 201 },
  );
}
