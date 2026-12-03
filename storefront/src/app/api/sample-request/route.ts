import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/tenant-auth';
import {
  enforcePublicRateLimit,
  sanitizeAlertText,
  sanitizeSafeHttpUrl,
  shortSha256,
  verifyTurnstileRequest,
} from '@/lib/security-guard';

export const dynamic = 'force-dynamic';

const SampleRequestSchema = z.object({
  contactName: z.string().trim().min(1, 'Please enter your name.').max(120),
  contactEmail: z.string().trim().email('Please enter a valid work email.').max(200),
  companyWebsite: z.string().trim().max(200).optional().default(''),
  dreamCustomers: z.string().trim().max(600).optional().default(''),
  isAgency: z.boolean().optional().default(false),
  projectOption: z.string().trim().min(1).max(160).optional().default('Free 50-Account Sample ($0 · 48 Hours)'),
  targetBuyers: z
    .string()
    .trim()
    .min(5, 'Please share a quick description of who you sell to.')
    .max(2500),
  deliveryMethod: z.string().trim().min(1).max(100).optional().default('CSV Spreadsheet'),
});

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
]);

function deriveWebsiteFromEmail(email: string): string {
  const dom = email.trim().toLowerCase().split('@')[1] || '';
  if (!dom || PERSONAL_EMAIL_DOMAINS.has(dom)) return '';
  return dom;
}

function normalizeWebsite(raw: string): string {
  return sanitizeSafeHttpUrl(raw) || '';
}

function extractCompanyLabel(website: string): string {
  return website
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0];
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendFounderAlertEmail(payload: {
  leadId: string | null;
  contactName: string;
  contactEmail: string;
  companyWebsite: string;
  dreamCustomers: string;
  isAgency: boolean;
  projectOption: string;
  targetBuyers: string;
  deliveryMethod: string;
}): Promise<{ sent: boolean; detail?: string }> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey || resendKey.startsWith('re_mock')) {
    return { sent: false, detail: 'RESEND_API_KEY not configured' };
  }

  const toEmail = process.env.FOUNDER_ALERT_EMAIL || 'ops@salesautonomy.com';
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Sales Autonomy <alerts@salesautonomy.com>';
  const badge = payload.isAgency ? 'Agency Partner' : 'Direct Buyer';
  const subject = `[50 Free Accounts · ${badge}] ${extractCompanyLabel(payload.companyWebsite)}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; color: #141413; line-height: 1.55;">
      <p style="font-size: 12px; color: #2e6f40; font-weight: 600; margin: 0 0 8px;">NEW 50-ACCOUNT SAMPLE REQUEST</p>
      <h2 style="margin: 0 0 16px; font-size: 22px;">${escapeHtml(payload.contactName)} (${escapeHtml(extractCompanyLabel(payload.companyWebsite))})</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px;">
        <tr><td style="padding: 6px 0; color: #5c5852; width: 140px;">Work Email</td><td style="padding: 6px 0;"><strong>${escapeHtml(payload.contactEmail)}</strong></td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">Website</td><td style="padding: 6px 0;">${escapeHtml(normalizeWebsite(payload.companyWebsite))}</td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">Buyer Type</td><td style="padding: 6px 0;"><strong>${badge}</strong></td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">Option</td><td style="padding: 6px 0;">${escapeHtml(payload.projectOption)}</td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">Delivery Stack</td><td style="padding: 6px 0;">${escapeHtml(payload.deliveryMethod)}</td></tr>
        ${payload.dreamCustomers ? `<tr><td style="padding: 6px 0; color: #5c5852;">Dream Customers</td><td style="padding: 6px 0;"><strong>${escapeHtml(payload.dreamCustomers)}</strong></td></tr>` : ''}
        <tr><td style="padding: 6px 0; color: #5c5852;">Supabase Lead ID</td><td style="padding: 6px 0; font-family: monospace;">${escapeHtml(payload.leadId || 'logged-only')}</td></tr>
      </table>
      <div style="background: #faf9f5; border: 1px solid #e5e2d9; border-radius: 10px; padding: 14px; margin-bottom: 18px;">
        <div style="font-size: 12px; font-weight: 600; color: #5c5852; margin-bottom: 6px;">TARGET BUYER BRIEF</div>
        <div style="white-space: pre-wrap; font-size: 14px;">${escapeHtml(payload.targetBuyers)}</div>
      </div>
      <p style="font-size: 12px; color: #6b665e;">Hit Reply to email ${escapeHtml(payload.contactName)} directly.</p>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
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

    if (!res.ok) {
      const errText = await res.text();
      console.error('[sample-request] Resend alert failed:', res.status, errText);
      return { sent: false, detail: `HTTP ${res.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.error('[sample-request] Resend network error:', err);
    return { sent: false, detail: 'network_error' };
  }
}

export async function POST(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, 'sample_request', 6, 15 * 60_000);
  if (!rl.ok) return rl.response;

  try {
    const rawBody = await req.json();
    const parsed = SampleRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message || 'Please check the required fields.';
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }

    const turnstile = await verifyTurnstileRequest({
      req,
      body: rawBody as Record<string, unknown>,
      expectedAction: 'sample_request',
    });
    if (!turnstile.ok) return turnstile.response;

    const data = parsed.data;
    const rawSite = data.companyWebsite || deriveWebsiteFromEmail(data.contactEmail) || 'direct-request';
    const websiteUrl = rawSite === 'direct-request' ? '' : normalizeWebsite(rawSite);
    const companyName =
      rawSite === 'direct-request' ? data.contactName : extractCompanyLabel(rawSite);
    const submittedAt = new Date().toISOString();

    let leadId: string | null = null;
    let savedToDb = false;

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: inserted, error: dbErr } = await admin
        .from('leads')
        .insert([
          {
            company_name: companyName,
            contact_email: data.contactEmail,
            website_url: websiteUrl,
            source: 'salesautonomy_free_sample_form',
            status: 'prospect',
            next_action: 'Deliver 50 free sample accounts within 48 hours',
            notes: [
              `Contact: ${data.contactName}`,
              `Type: ${data.isAgency ? 'Agency / GTM Consultant' : 'Direct Buyer'}`,
              `Option: ${data.projectOption}`,
              `Delivery: ${data.deliveryMethod}`,
              data.dreamCustomers ? `Dream Customers: ${data.dreamCustomers}` : null,
              `Target Market: ${data.targetBuyers}`,
            ]
              .filter(Boolean)
              .join('\n'),
            metadata: {
              contact_name: data.contactName,
              is_agency: data.isAgency,
              project_option: data.projectOption,
              dream_customers: data.dreamCustomers || null,
              target_buyers: data.targetBuyers,
              delivery_method: data.deliveryMethod,
              submitted_at: submittedAt,
            },
          },
        ])
        .select('id')
        .single();

      if (dbErr) {
        console.error('[sample-request] Supabase insert error:', dbErr.message);
      } else if (inserted?.id) {
        leadId = String(inserted.id);
        savedToDb = true;
      }
    }

    // Emit structured non-PII operational log (never print personal names or emails to stdout)
    console.log(
      JSON.stringify({
        event: 'free_sample_request',
        lead_id: leadId,
        saved_to_db: savedToDb,
        company_website: websiteUrl,
        is_agency: data.isAgency,
        project_option: data.projectOption,
        delivery_method: data.deliveryMethod,
        submitted_at: submittedAt,
      }),
    );

    await sendFounderAlertEmail({
      leadId,
      ...data,
      companyWebsite: rawSite,
    });

    // Optional instant Slack / Discord / Zapier webhook notification
    const webhookUrl = process.env.FOUNDER_WEBHOOK_URL;
    if (webhookUrl && webhookUrl.startsWith('https://')) {
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({
            text: sanitizeAlertText(
              `New 50-Account Sample Request: ${data.contactName} (${data.contactEmail}) | ${data.projectOption} | ${data.deliveryMethod}\nTarget: ${data.targetBuyers}`,
            ),
            lead_id: leadId,
          }),
        });
      } catch {
        // non-fatal
      }
    }

    const publicRequestRef = leadId
      ? `req_${shortSha256(leadId)}`
      : `req_${shortSha256(`${data.contactEmail}:${submittedAt}`)}`;

    return NextResponse.json(
      {
        ok: true,
        requestId: publicRequestRef,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[sample-request] Unexpected error:', err);
    return NextResponse.json(
      { ok: false, error: 'We could not process that request. Please try again.' },
      { status: 500 },
    );
  }
}
