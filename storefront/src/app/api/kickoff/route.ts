import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

const KickoffSchema = z.object({
  companyName: z.string().trim().min(1, 'Please enter your company name.').max(140),
  contactEmail: z.string().trim().email('Please enter a valid work email.').max(200),
  vertical: z.string().trim().min(1, 'Please choose or name your vertical.').max(100),
  statesOrGeography: z.string().trim().min(1, 'Please enter your target states or regions.').max(300),
  sizeRule: z.string().trim().min(1, 'Please enter your minimum size rule.').max(200),
  targetBuyerTitles: z.string().trim().max(400).optional().default(''),
  lockedColumns: z.array(z.string().trim().min(1).max(80)).min(1).max(5),
  exclusions: z.array(z.string().trim().max(120)).optional().default([]),
  customExclusionNote: z.string().trim().max(1000).optional().default(''),
  excludedDomains: z.array(z.string().trim().max(253)).max(5000).optional().default([]),
  deliveryStack: z.string().trim().min(1).max(100),
});

function slugifyTenant(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 36) || 'client_workspace'
  );
}

function cleanDomain(raw: string): string | null {
  let s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('@')) s = s.split('@')[1] || '';
  s = s.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0] || '';
  if (!s || !s.includes('.') || s.length > 253) return null;
  return s;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inferIngestorName(vertical: string): string {
  const v = vertical.toLowerCase();
  if (v.includes('health') || v.includes('clinic') || v.includes('dental')) return 'healthcare_nppes';
  if (v.includes('fleet') || v.includes('truck') || v.includes('freight')) return 'fleets_fmcsa';
  if (v.includes('gov') || v.includes('federal') || v.includes('contract')) return 'govcon_usaspending';
  if (v.includes('permit') || v.includes('construct') || v.includes('trade')) return 'permits_socrata';
  if (v.includes('k12') || v.includes('school') || v.includes('ats') || v.includes('tech')) return 'k12_web_tech';
  if (v.includes('benefit') || v.includes('5500') || v.includes('hr')) return 'benefits_form5500';
  return 'custom_sources';
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = KickoffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || 'Please check the required fields.' },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const tenantSlug = slugifyTenant(d.companyName);
    const cleanExcluded = Array.from(
      new Set(d.excludedDomains.map(cleanDomain).filter((x): x is string => Boolean(x))),
    );
    const titles = d.targetBuyerTitles
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const exclusionSummary = [...d.exclusions, d.customExclusionNote]
      .map((s) => s.trim())
      .filter(Boolean)
      .join('; ');

    // Ready-to-run JSON manifest matching pipelines/run_client_pipeline.mjs
    const pipelineManifest = {
      tenant_id: tenantSlug,
      vertical: d.vertical.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
      fit_rules: [
        `Target geography: ${d.statesOrGeography}.`,
        `Size rule: ${d.sizeRule}.`,
        exclusionSummary ? `Hard exclusions: ${exclusionSummary}.` : null,
      ]
        .filter(Boolean)
        .join(' '),
      target_buyer_titles: titles.length > 0 ? titles : ['Director of Operations', 'VP of Operations'],
      requested_columns: d.lockedColumns,
      exclude_domains_file: cleanExcluded.length > 0 ? `clients/${tenantSlug}_exclude_domains.txt` : '',
      ingestor: {
        name: inferIngestorName(d.vertical),
        args: {
          states: d.statesOrGeography,
        },
      },
      limit: 500,
      concurrency: 3,
      resolve_domains: true,
      research: true,
      delivery: {
        stack_preference: d.deliveryStack,
        supabase: true,
      },
    };

    let kickoffId: string | null = null;
    let savedToDb = false;

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: inserted, error } = await admin
        .from('leads')
        .insert([
          {
            company_name: d.companyName,
            contact_email: d.contactEmail,
            website_url: '',
            source: 'salesautonomy_paid_kickoff',
            status: 'won',
            next_action: `Run full build for ${tenantSlug} (${d.lockedColumns.length} columns, ${cleanExcluded.length} suppressed domains)`,
            notes: [
              `Vertical: ${d.vertical}`,
              `Geography: ${d.statesOrGeography}`,
              `Size Rule: ${d.sizeRule}`,
              `Locked Columns: ${d.lockedColumns.join(', ')}`,
              `Exclusions: ${exclusionSummary || 'None specified'}`,
              `Suppressed Customer Domains: ${cleanExcluded.length}`,
              `Delivery Stack: ${d.deliveryStack}`,
            ].join('\n'),
            metadata: {
              kind: 'paid_kickoff_spec',
              tenant_slug: tenantSlug,
              pipeline_manifest: pipelineManifest,
              excluded_domains_count: cleanExcluded.length,
              excluded_domains_sample: cleanExcluded.slice(0, 200),
              submitted_at: new Date().toISOString(),
            },
          },
        ])
        .select('id')
        .single();

      if (error) {
        console.error('[kickoff] Supabase insert error:', error.message);
      } else if (inserted?.id) {
        kickoffId = String(inserted.id);
        savedToDb = true;
      }
    }

    // Send instant Founder alert with copy-paste JSON manifest
    let emailAlertSent = false;
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey && !resendKey.startsWith('re_mock')) {
      const toEmail = process.env.FOUNDER_ALERT_EMAIL || 'ops@salesautonomy.com';
      const fromEmail =
        process.env.RESEND_FROM_EMAIL || 'Sales Autonomy <alerts@salesautonomy.com>';
      const manifestPretty = JSON.stringify(pipelineManifest, null, 2);

      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 640px; color: #141413; line-height: 1.55;">
          <p style="font-size: 12px; color: #2e6f40; font-weight: 600; margin: 0 0 8px;">PAID BUILD KICKOFF LOCKED</p>
          <h2 style="margin: 0 0 14px; font-size: 22px;">${escapeHtml(d.companyName)} (${escapeHtml(d.vertical)})</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 16px;">
            <tr><td style="padding: 5px 0; color: #5c5852; width: 160px;">Client Email</td><td style="padding: 5px 0;"><strong>${escapeHtml(d.contactEmail)}</strong></td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Geography</td><td style="padding: 5px 0;">${escapeHtml(d.statesOrGeography)}</td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Size Rule</td><td style="padding: 5px 0;">${escapeHtml(d.sizeRule)}</td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Locked 5 Columns</td><td style="padding: 5px 0;"><strong>${escapeHtml(d.lockedColumns.join(' · '))}</strong></td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Hard Exclusions</td><td style="padding: 5px 0;">${escapeHtml(exclusionSummary || 'None')}</td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Suppressed Domains</td><td style="padding: 5px 0;"><strong>${cleanExcluded.length} existing customer domains</strong></td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Delivery Stack</td><td style="padding: 5px 0;">${escapeHtml(d.deliveryStack)}</td></tr>
          </table>
          <div style="background: #141413; color: #faf9f5; border-radius: 10px; padding: 14px; font-family: monospace; font-size: 12px; white-space: pre-wrap; overflow-x: auto;">${escapeHtml(manifestPretty)}</div>
        </div>
      `;

      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [toEmail],
            reply_to: d.contactEmail,
            subject: `[Kickoff Locked] ${d.companyName} — ${d.vertical} (${cleanExcluded.length} suppressed)`,
            html,
          }),
        });
        emailAlertSent = res.ok;
      } catch {
        emailAlertSent = false;
      }
    }

    // Optional instant Slack / Discord / Zapier webhook notification
    const webhookUrl = process.env.FOUNDER_WEBHOOK_URL;
    if (webhookUrl && webhookUrl.startsWith('https://')) {
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: `Kickoff Locked: ${d.companyName} (${d.contactEmail}) | ${d.vertical} | ${d.lockedColumns.length} cols | ${cleanExcluded.length} suppressed domains`,
            kickoff_id: kickoffId,
            pipeline_manifest: pipelineManifest,
          }),
        });
      } catch {
        // non-fatal
      }
    }

    return NextResponse.json(
      {
        ok: true,
        kickoffId: kickoffId || `kick_${Date.now()}`,
        savedToDb,
        emailAlertSent,
        excludedDomainsCount: cleanExcluded.length,
        pipelineManifest,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[kickoff] Unexpected error:', err);
    return NextResponse.json(
      { ok: false, error: 'We could not save your kickoff spec. Please try again.' },
      { status: 500 },
    );
  }
}
