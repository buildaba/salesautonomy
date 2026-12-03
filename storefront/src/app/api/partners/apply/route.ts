import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createCorsPreflightResponse,
  getCorsHeaders,
  getSupabaseAdmin,
} from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

const TRACK_LABELS = {
  builder_bounty: 'Builder Bounty',
  agency_partner: 'Clay & Outbound Agency Partner',
  tech_partner: 'Technology Partner',
} as const;

const TRACK_NEXT_ACTIONS = {
  builder_bounty: 'Review submitted Clay/n8n workflow for $250-$500 Builder Bounty',
  agency_partner: 'Approve 20% recurring Agency Partner commission and Agency Directory slot',
  tech_partner: 'Review OpenAPI 3.1 / MCP Technology Partner integration proposal',
} as const;

const PartnerApplySchema = z.object({
  track: z.enum(['builder_bounty', 'agency_partner', 'tech_partner'], {
    error: 'Pick a partner track before submitting.',
  }),
  name: z
    .string({ error: 'Enter your name before submitting.' })
    .trim()
    .min(1, 'Enter your name before submitting.')
    .max(120, 'Name must be 120 characters or fewer.'),
  email: z
    .string({ error: 'Enter a valid email address so we can reply.' })
    .trim()
    .email('Enter a valid email address so we can reply.')
    .max(200),
  company_or_handle: z.string().trim().max(160).optional(),
  workflow_url: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2500).optional(),
});

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

function normalizeOptionalUrl(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(cleaned)) return `https://${cleaned}`;
  return cleaned;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendResendPartnerAlert(payload: {
  leadId: string | null;
  track: keyof typeof TRACK_LABELS;
  name: string;
  email: string;
  companyOrHandle: string | null;
  workflowUrl: string | null;
  notes: string | null;
}): Promise<boolean> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return false;

  const toEmail = process.env.FOUNDER_ALERT_EMAIL || 'ryandeniswalker@gmail.com';
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Sales Autonomy <alerts@salesautonomy.com>';
  const trackLabel = TRACK_LABELS[payload.track];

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
        reply_to: payload.email,
        subject: `[${trackLabel}] ${payload.name}${payload.companyOrHandle ? ` (${payload.companyOrHandle})` : ''}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; color: #141413; line-height: 1.55;">
            <p style="font-size: 12px; color: #2e6f40; font-weight: 600; margin: 0 0 8px;">NEW PARTNER APPLICATION · ${escapeHtml(trackLabel.toUpperCase())}</p>
            <h2 style="margin: 0 0 14px; font-size: 20px;">${escapeHtml(payload.name)}</h2>
            <p style="margin: 0 0 6px; font-size: 14px;"><strong>Email:</strong> ${escapeHtml(payload.email)}</p>
            ${payload.companyOrHandle ? `<p style="margin: 0 0 6px; font-size: 14px;"><strong>Company / Handle:</strong> ${escapeHtml(payload.companyOrHandle)}</p>` : ''}
            ${payload.workflowUrl ? `<p style="margin: 0 0 6px; font-size: 14px;"><strong>Workflow / Site URL:</strong> ${escapeHtml(payload.workflowUrl)}</p>` : ''}
            <p style="margin: 0 0 12px; font-size: 14px;"><strong>Lead ID:</strong> <code>${escapeHtml(payload.leadId || 'preview')}</code></p>
            ${payload.notes ? `<div style="background: #faf9f5; border: 1px solid #e5e2d9; border-radius: 10px; padding: 14px; font-size: 14px; white-space: pre-wrap;">${escapeHtml(payload.notes)}</div>` : ''}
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
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Send a valid JSON payload with your partner details.' },
      { status: 400, headers: getCorsHeaders() },
    );
  }

  const parsed = PartnerApplySchema.safeParse(rawBody);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message || 'Check the required fields and try submitting again.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: 400, headers: getCorsHeaders() },
    );
  }

  const data = parsed.data;
  const normalizedEmail = data.email.toLowerCase();
  const companyOrHandle = data.company_or_handle?.trim() || null;
  const workflowUrl = normalizeOptionalUrl(data.workflow_url);
  const notes = data.notes?.trim() || null;
  const submittedAt = new Date().toISOString();
  const trackLabel = TRACK_LABELS[data.track];

  let leadId: string | null = null;
  let persisted = false;

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data: inserted, error: dbErr } = await admin
        .from('leads')
        .insert([
          {
            company_name: companyOrHandle || data.name,
            contact_email: normalizedEmail,
            website_url: workflowUrl,
            source: 'salesautonomy_partner_apply',
            status: 'prospect',
            next_action: TRACK_NEXT_ACTIONS[data.track],
            notes: [
              `Track: ${trackLabel}`,
              `Applicant: ${data.name}`,
              companyOrHandle ? `Company/Handle: ${companyOrHandle}` : null,
              workflowUrl ? `URL: ${workflowUrl}` : null,
              notes ? `Notes: ${notes}` : null,
            ]
              .filter(Boolean)
              .join('\n'),
            metadata: {
              track: data.track,
              track_label: trackLabel,
              applicant_name: data.name,
              company_or_handle: companyOrHandle,
              workflow_url: workflowUrl,
              notes,
              submitted_at: submittedAt,
            },
          },
        ])
        .select('id')
        .single();

      if (dbErr) {
        console.warn('[partners/apply] Supabase insert warning:', dbErr.message);
      } else if (inserted?.id) {
        leadId = String(inserted.id);
        persisted = true;
      }
    } catch (err) {
      console.warn(
        '[partners/apply] Supabase unreachable; using local preview response:',
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    JSON.stringify({
      event: 'partner_application_submitted',
      application_id: leadId,
      persisted,
      track: data.track,
      name: data.name,
      email: normalizedEmail,
      company_or_handle: companyOrHandle,
      workflow_url: workflowUrl,
      submitted_at: submittedAt,
    }),
  );

  if (persisted) {
    void sendResendPartnerAlert({
      leadId,
      track: data.track,
      name: data.name,
      email: normalizedEmail,
      companyOrHandle,
      workflowUrl,
      notes,
    });

    return NextResponse.json(
      {
        ok: true,
        application_id: leadId,
        track: data.track,
        persisted: true,
        message: 'Application received. We review partner submissions within 2 business days.',
      },
      { status: 201, headers: getCorsHeaders() },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      application_id: `partner_preview_${Date.now()}`,
      track: data.track,
      persisted: false,
      message:
        'Application received in local preview mode. Connect Supabase to store submissions.',
    },
    { status: 200, headers: getCorsHeaders() },
  );
}
