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

const DiagnosticRequestSchema = z.object({
  contactName: z.string().trim().min(1, 'Enter your name.').max(120),
  contactEmail: z.string().trim().email('Enter a valid work email.').max(200),
  companyWebsite: z.string().trim().max(200).optional().default(''),
  dreamCustomers: z.string().trim().max(600).optional().default(''),
  isAgency: z.boolean().optional().default(false),
  diagnosticTier: z
    .enum(['diagnostic-lite', 'executive-diagnostic'])
    .optional()
    .default('executive-diagnostic'),
  projectOption: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .optional()
    .default('Executive Market & Signal Diagnostic ($2,500)'),
  dealAcv: z.string().trim().max(40).optional().default(''),
  salesTeamSize: z.string().trim().max(40).optional().default(''),
  crmStack: z.string().trim().max(120).optional().default(''),
  selectedModules: z.array(z.string().trim().max(80)).max(6).optional().default([]),
  selectedColumns: z.array(z.string().trim().max(100)).max(5).optional().default([]),
  targetBuyers: z
    .string()
    .trim()
    .min(5, 'Share a short description of your target market.')
    .max(2500),
  deliveryMethod: z.string().trim().min(1).max(100).optional().default('HubSpot'),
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

function computeQualification(dealAcv: string, salesTeamSize: string): boolean {
  const acv = dealAcv.trim().toLowerCase();
  const team = salesTeamSize.trim().toLowerCase();

  const meetsAcv =
    acv.includes('75k') ||
    (acv.includes('25k') && !acv.startsWith('<') && !acv.includes('under'));

  const hasSalesCapacity =
    team.includes('3') || team.includes('10') || team.includes('founder');

  return meetsAcv && hasSalesCapacity;
}

function resolveCheckoutUrl(tier: 'diagnostic-lite' | 'executive-diagnostic'): string | null {
  const raw =
    tier === 'diagnostic-lite'
      ? process.env.NEXT_PUBLIC_STRIPE_DIAGNOSTIC_999_URL
      : process.env.NEXT_PUBLIC_STRIPE_DIAGNOSTIC_2500_URL;
  if (!raw || !raw.trim()) return null;
  return sanitizeSafeHttpUrl(raw.trim());
}

async function sendFounderAlertEmail(payload: {
  leadId: string | null;
  contactName: string;
  contactEmail: string;
  companyWebsite: string;
  dreamCustomers: string;
  diagnosticTier: string;
  projectOption: string;
  dealAcv: string;
  salesTeamSize: string;
  crmStack: string;
  selectedModules: string[];
  targetBuyers: string;
  deliveryMethod: string;
  qualified: boolean;
}): Promise<{ sent: boolean; detail?: string }> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey || resendKey.startsWith('re_mock')) {
    return { sent: false, detail: 'RESEND_API_KEY not configured' };
  }

  const toEmail = process.env.FOUNDER_ALERT_EMAIL || 'ops@salesautonomy.com';
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Sales Autonomy <alerts@salesautonomy.com>';
  const tierTag = payload.diagnosticTier === 'diagnostic-lite' ? '$999 Lite' : '$2,500 Executive';
  const fitTag = payload.qualified ? 'Qualified' : 'Review Fit';
  const subject = `[Diagnostic ${tierTag} · ${fitTag}] ${extractCompanyLabel(payload.companyWebsite)}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; color: #141413; line-height: 1.55;">
      <p style="font-size: 12px; color: #2e6f40; font-weight: 600; margin: 0 0 8px;">NEW MARKET DIAGNOSTIC APPLICATION (${escapeHtml(fitTag.toUpperCase())})</p>
      <h2 style="margin: 0 0 16px; font-size: 22px;">${escapeHtml(payload.contactName)} (${escapeHtml(extractCompanyLabel(payload.companyWebsite))})</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px;">
        <tr><td style="padding: 6px 0; color: #5c5852; width: 150px;">Work Email</td><td style="padding: 6px 0;"><strong>${escapeHtml(payload.contactEmail)}</strong></td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">Website</td><td style="padding: 6px 0;">${escapeHtml(normalizeWebsite(payload.companyWebsite))}</td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">Diagnostic Tier</td><td style="padding: 6px 0;"><strong>${escapeHtml(payload.projectOption)}</strong></td></tr>
        ${payload.selectedModules.length > 0 ? `<tr><td style="padding: 6px 0; color: #5c5852;">Target Modules</td><td style="padding: 6px 0;"><strong>${escapeHtml(payload.selectedModules.join(', '))}</strong></td></tr>` : ''}
        <tr><td style="padding: 6px 0; color: #5c5852;">Deal ACV</td><td style="padding: 6px 0;">${escapeHtml(payload.dealAcv || 'Not specified')}</td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">Sales Team</td><td style="padding: 6px 0;">${escapeHtml(payload.salesTeamSize || 'Not specified')}</td></tr>
        <tr><td style="padding: 6px 0; color: #5c5852;">CRM / Stack</td><td style="padding: 6px 0;">${escapeHtml(payload.crmStack || payload.deliveryMethod)}</td></tr>
        ${payload.dreamCustomers ? `<tr><td style="padding: 6px 0; color: #5c5852;">Dream Accounts</td><td style="padding: 6px 0;"><strong>${escapeHtml(payload.dreamCustomers)}</strong></td></tr>` : ''}
        <tr><td style="padding: 6px 0; color: #5c5852;">Supabase Lead ID</td><td style="padding: 6px 0; font-family: monospace;">${escapeHtml(payload.leadId || 'logged-only')}</td></tr>
      </table>
      <div style="background: #faf9f5; border: 1px solid #e5e2d9; border-radius: 10px; padding: 14px; margin-bottom: 18px;">
        <div style="font-size: 12px; font-weight: 600; color: #5c5852; margin-bottom: 6px;">TARGET MARKET &amp; SIGNAL BRIEF</div>
        <div style="white-space: pre-wrap; font-size: 14px;">${escapeHtml(payload.targetBuyers)}</div>
      </div>
      <p style="font-size: 12px; color: #6b665e;">Hit Reply to message ${escapeHtml(payload.contactName)} directly.</p>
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
    const parsed = DiagnosticRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message || 'Check the required fields and try again.';
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }

    const turnstile = await verifyTurnstileRequest({
      req,
      body: rawBody as Record<string, unknown>,
      expectedAction: 'sample_request',
    });
    if (!turnstile.ok) return turnstile.response;

    const data = parsed.data;
    const stackLabel = data.crmStack || data.deliveryMethod;
    const rawSite =
      data.companyWebsite || deriveWebsiteFromEmail(data.contactEmail) || 'direct-request';
    const websiteUrl = rawSite === 'direct-request' ? '' : normalizeWebsite(rawSite);
    const companyName =
      rawSite === 'direct-request' ? data.contactName : extractCompanyLabel(rawSite);
    const submittedAt = new Date().toISOString();

    const qualified = computeQualification(data.dealAcv, data.salesTeamSize);
    const checkoutUrl = resolveCheckoutUrl(data.diagnosticTier);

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
            source: 'salesautonomy_diagnostic_gate',
            status: 'prospect',
            next_action: qualified
              ? `Send ${data.diagnosticTier} checkout & start diagnostic scope`
              : `Review ACV/team fit and confirm ${data.diagnosticTier} scope`,
            notes: [
              `Sponsor: ${data.contactName}`,
              `Tier: ${data.projectOption} (${data.diagnosticTier})`,
              `Qualified ($25k+ ACV): ${qualified ? 'Yes' : 'Review'}`,
              data.dealAcv ? `Deal ACV: ${data.dealAcv}` : null,
              data.salesTeamSize ? `Sales Team: ${data.salesTeamSize}` : null,
              `CRM Stack: ${stackLabel}`,
              data.selectedModules.length > 0
                ? `Modules: ${data.selectedModules.join(', ')}`
                : null,
              data.dreamCustomers ? `Dream Accounts: ${data.dreamCustomers}` : null,
              data.selectedColumns.length > 0
                ? `Columns: ${data.selectedColumns.join(', ')}`
                : null,
              `Target Market: ${data.targetBuyers}`,
            ]
              .filter(Boolean)
              .join('\n'),
            metadata: {
              contact_name: data.contactName,
              diagnostic_tier: data.diagnosticTier,
              project_option: data.projectOption,
              deal_acv: data.dealAcv || null,
              sales_team_size: data.salesTeamSize || null,
              crm_stack: stackLabel,
              qualified,
              is_agency: data.isAgency,
              dream_customers: data.dreamCustomers || null,
              selected_modules: data.selectedModules,
              selected_columns: data.selectedColumns,
              target_buyers: data.targetBuyers,
              delivery_method: stackLabel,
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
        event: 'diagnostic_application',
        lead_id: leadId,
        saved_to_db: savedToDb,
        company_website: websiteUrl,
        diagnostic_tier: data.diagnosticTier,
        qualified,
        deal_acv: data.dealAcv || null,
        sales_team_size: data.salesTeamSize || null,
        crm_stack: stackLabel,
        submitted_at: submittedAt,
      }),
    );

    await sendFounderAlertEmail({
      leadId,
      contactName: data.contactName,
      contactEmail: data.contactEmail,
      companyWebsite: rawSite,
      dreamCustomers: data.dreamCustomers,
      diagnosticTier: data.diagnosticTier,
      projectOption: data.projectOption,
      dealAcv: data.dealAcv,
      salesTeamSize: data.salesTeamSize,
      crmStack: stackLabel,
      selectedModules: data.selectedModules,
      targetBuyers: data.targetBuyers,
      deliveryMethod: stackLabel,
      qualified,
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
              `New Market Diagnostic (${qualified ? 'Qualified' : 'Review'}): ${data.contactName} (${data.contactEmail}) | ${data.projectOption}${data.selectedModules.length > 0 ? ` | Modules: ${data.selectedModules.join(', ')}` : ''} | ACV ${data.dealAcv || 'n/a'} | ${stackLabel}\nTarget: ${data.targetBuyers}`,
            ),
            lead_id: leadId,
          }),
        });
      } catch {
        // non-fatal
      }
    }

    const publicRequestRef = leadId
      ? `diag_${shortSha256(leadId)}`
      : `diag_${shortSha256(`${data.contactEmail}:${submittedAt}`)}`;

    return NextResponse.json(
      {
        ok: true,
        requestId: publicRequestRef,
        qualified,
        diagnosticTier: data.diagnosticTier,
        checkoutUrl,
        previewBriefUrl: '/brief/demo-healthcare',
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[sample-request] Unexpected error:', err);
    return NextResponse.json(
      { ok: false, error: 'We could not save that request. Check your connection and try again.' },
      { status: 500 },
    );
  }
}
