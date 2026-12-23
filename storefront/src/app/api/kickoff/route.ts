import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/tenant-auth';
import {
  enforcePublicRateLimit,
  sanitizeAlertText,
  shortSha256,
  verifyTurnstileRequest,
} from '@/lib/security-guard';

export const dynamic = 'force-dynamic';

const KickoffSchema = z.object({
  companyName: z.string().trim().min(1, 'Enter your company name.').max(140),
  contactEmail: z.string().trim().email('Enter a valid work email.').max(200),
  vertical: z.string().trim().min(1, 'Choose or name your vertical.').max(100),
  statesOrGeography: z.string().trim().min(1, 'Enter your target states or regions.').max(300),
  sizeRule: z.string().trim().min(1, 'Enter your minimum size rule.').max(200),
  targetBuyerTitles: z.string().trim().max(400).optional().default(''),
  lockedColumns: z.array(z.string().trim().min(1).max(80)).min(1).max(5),
  exclusions: z.array(z.string().trim().max(120)).max(20).optional().default([]),
  customExclusionNote: z.string().trim().max(1000).optional().default(''),
  excludedDomains: z.array(z.string().trim().max(253)).max(500).optional().default([]),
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
  if (v.includes('health') || v.includes('clinic') || v.includes('dental') || v.includes('aba')) {
    return 'healthcare_nppes';
  }
  if (v.includes('fleet') || v.includes('truck') || v.includes('freight') || v.includes('carrier')) {
    return 'fleets_fmcsa';
  }
  // Check commercial trades/permits BEFORE GovCon so "Commercial HVAC Contractors" never misroutes
  if (
    v.includes('permit') ||
    v.includes('construct') ||
    v.includes('trade') ||
    v.includes('hvac') ||
    v.includes('plumb') ||
    v.includes('roof') ||
    v.includes('electric') ||
    v.includes('commercial contractor')
  ) {
    return 'permits_socrata';
  }
  if (v.includes('gov') || v.includes('federal') || v.includes('defense') || v.includes('usaspending')) {
    return 'govcon_usaspending';
  }
  if (v.includes('k12') || v.includes('k-12') || v.includes('school') || v.includes('ats') || v.includes('tech')) {
    return 'k12_web_tech';
  }
  if (v.includes('benefit') || v.includes('5500') || v.includes('hr') || v.includes('employer')) {
    return 'benefits_form5500';
  }
  return 'custom_sources';
}

const US_STATE_CODES = new Set([
  'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME',
  'MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI',
  'SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY',
]);

function extractStateList(raw: string): string {
  const matches = raw.toUpperCase().match(/\b[A-Z]{2}\b/g) || [];
  const valid = Array.from(new Set(matches.filter((code) => US_STATE_CODES.has(code))));
  return valid.length > 0 ? valid.join(',') : raw.trim();
}

function parseScaledNumber(text: string): number | null {
  const match = text.match(/(\d[\d,]*(?:\.\d+)?)\s*([kmb])?\b/i);
  if (!match) return null;
  const base = Number.parseFloat(match[1].replace(/,/g, ''));
  if (!Number.isFinite(base)) return null;
  const suffix = (match[2] || '').toLowerCase();
  const mult = suffix === 'b' ? 1_000_000_000 : suffix === 'm' ? 1_000_000 : suffix === 'k' ? 1_000 : 1;
  return Math.round(base * mult);
}

function buildIngestorArgs(
  ingestorName: string,
  d: z.infer<typeof KickoffSchema>,
): Record<string, string | number | boolean> {
  const statesRaw = d.statesOrGeography.trim();
  const isAllUs = /\b(all\s*us|nationwide|united\s*states|national|all)\b/i.test(statesRaw);
  const cleanStates = isAllUs ? '' : extractStateList(statesRaw);
  const firstNum = parseScaledNumber(d.sizeRule);

  if (ingestorName === 'healthcare_nppes') {
    const args: Record<string, string | number | boolean> = {
      'min-locations': firstNum && firstNum >= 2 && firstNum <= 100 ? firstNum : 3,
    };
    if (cleanStates) args.states = cleanStates;
    return args;
  }
  if (ingestorName === 'fleets_fmcsa') {
    const args: Record<string, string | number | boolean> = {
      'min-units': firstNum && firstNum >= 5 && firstNum <= 2000 ? firstNum : 20,
    };
    if (cleanStates) args.states = cleanStates;
    return args;
  }
  if (ingestorName === 'permits_socrata') {
    const args: Record<string, string | number | boolean> = {
      'min-value': firstNum && firstNum >= 50_000 ? firstNum : 250_000,
    };
    if (cleanStates) args.states = cleanStates;
    return args;
  }
  if (ingestorName === 'govcon_usaspending') {
    const args: Record<string, string | number | boolean> = {
      'min-award': firstNum && firstNum >= 100_000 ? firstNum : 500_000,
    };
    if (cleanStates) args.states = cleanStates;
    return args;
  }
  if (ingestorName === 'benefits_form5500') {
    const args: Record<string, string | number | boolean> = {
      'min-employees': firstNum && firstNum >= 25 ? firstNum : 100,
      'auto-sync': true,
    };
    if (cleanStates) args.states = cleanStates;
    return args;
  }
  if (ingestorName === 'k12_web_tech') {
    const args: Record<string, string | number | boolean> = {
      'auto-sync': true,
    };
    if (cleanStates) args.states = cleanStates;
    return args;
  }
  return cleanStates ? { states: cleanStates } : {};
}

export async function POST(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, 'kickoff', 5, 15 * 60_000);
  if (!rl.ok) return rl.response;

  try {
    const body = await req.json();
    const parsed = KickoffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || 'Check the required fields and try again.' },
        { status: 400 },
      );
    }

    const turnstile = await verifyTurnstileRequest({
      req,
      body: body as Record<string, unknown>,
      expectedAction: 'kickoff',
    });
    if (!turnstile.ok) return turnstile.response;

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

    const inferredIngestor = inferIngestorName(d.vertical);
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
        name: inferredIngestor,
        args: buildIngestorArgs(inferredIngestor, d),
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

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: inserted, error } = await admin
        .from('leads')
        .insert([
          {
            company_name: d.companyName,
            contact_email: d.contactEmail,
            website_url: '',
            source: 'salesautonomy_diagnostic_scope_intake',
            status: 'prospect',
            next_action: `Verify diagnostic payment and launch scope for ${tenantSlug} (${d.lockedColumns.length} signals/columns, ${cleanExcluded.length} suppressed domains)`,
            notes: [
              `Vertical: ${d.vertical}`,
              `Geography: ${d.statesOrGeography}`,
              `Size Rule: ${d.sizeRule}`,
              `Locked Signals & Columns: ${d.lockedColumns.join(', ')}`,
              `Exclusions: ${exclusionSummary || 'None specified'}`,
              `Suppressed Customer Domains: ${cleanExcluded.length}`,
              `Target Stack: ${d.deliveryStack}`,
            ].join('\n'),
            metadata: {
              kind: 'diagnostic_scope_intake_pending_verification',
              tenant_slug: tenantSlug,
              pipeline_manifest: pipelineManifest,
              excluded_domains_count: cleanExcluded.length,
              excluded_domains: cleanExcluded,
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
      }
    }

    // Send instant Founder alert with copy-paste JSON manifest
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey && !resendKey.startsWith('re_mock')) {
      const toEmail = process.env.FOUNDER_ALERT_EMAIL || 'ops@salesautonomy.com';
      const fromEmail =
        process.env.RESEND_FROM_EMAIL || 'Sales Autonomy <alerts@salesautonomy.com>';
      const manifestPretty = JSON.stringify(pipelineManifest, null, 2);

      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 640px; color: #141413; line-height: 1.55;">
          <p style="font-size: 12px; color: #2e6f40; font-weight: 600; margin: 0 0 8px;">DIAGNOSTIC SCOPE INTAKE SUBMITTED</p>
          <h2 style="margin: 0 0 14px; font-size: 22px;">${escapeHtml(d.companyName)} (${escapeHtml(d.vertical)})</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 16px;">
            <tr><td style="padding: 5px 0; color: #5c5852; width: 160px;">Sponsor Email</td><td style="padding: 5px 0;"><strong>${escapeHtml(d.contactEmail)}</strong></td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Geography</td><td style="padding: 5px 0;">${escapeHtml(d.statesOrGeography)}</td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Size Rule</td><td style="padding: 5px 0;">${escapeHtml(d.sizeRule)}</td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Priority Signals / Cols</td><td style="padding: 5px 0;"><strong>${escapeHtml(d.lockedColumns.join(' · '))}</strong></td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Hard Exclusions</td><td style="padding: 5px 0;">${escapeHtml(exclusionSummary || 'None')}</td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Suppressed Domains</td><td style="padding: 5px 0;"><strong>${cleanExcluded.length} existing customer domains</strong></td></tr>
            <tr><td style="padding: 5px 0; color: #5c5852;">Target Stack</td><td style="padding: 5px 0;">${escapeHtml(d.deliveryStack)}</td></tr>
          </table>
          <div style="background: #141413; color: #faf9f5; border-radius: 10px; padding: 14px; font-family: monospace; font-size: 12px; white-space: pre-wrap; overflow-x: auto;">${escapeHtml(manifestPretty)}</div>
        </div>
      `;

      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({
            from: fromEmail,
            to: [toEmail],
            reply_to: d.contactEmail,
            subject: `[Diagnostic Scope] ${sanitizeAlertText(d.companyName, 80)} — ${sanitizeAlertText(d.vertical, 60)} (${cleanExcluded.length} suppressed)`,
            html,
          }),
        });
      } catch {
        // non-fatal
      }
    }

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
              `Diagnostic Scope Intake: ${d.companyName} (${d.contactEmail}) | ${d.vertical} | ${d.lockedColumns.length} signals/cols | ${cleanExcluded.length} suppressed domains`,
            ),
            kickoff_id: kickoffId,
          }),
        });
      } catch {
        // non-fatal
      }
    }

    // Public diagnostic scope summary returned to the buyer (omits internal ingestor names and file paths)
    const publicBuildSpec = {
      company_name: d.companyName,
      vertical: d.vertical,
      geography: d.statesOrGeography,
      size_rule: d.sizeRule,
      target_buyer_titles: pipelineManifest.target_buyer_titles,
      locked_columns: d.lockedColumns,
      exclusions: d.exclusions,
      excluded_domains_count: cleanExcluded.length,
      delivery_stack: d.deliveryStack,
    };

    const publicKickoffRef = kickoffId
      ? `kick_${shortSha256(kickoffId)}`
      : `kick_${shortSha256(`${tenantSlug}:${Date.now()}`)}`;

    return NextResponse.json(
      {
        ok: true,
        kickoffId: publicKickoffRef,
        excludedDomainsCount: cleanExcluded.length,
        pipelineManifest: publicBuildSpec,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[kickoff] Unexpected error:', err);
    return NextResponse.json(
      { ok: false, error: 'We could not save your diagnostic scope. Check your connection and try again.' },
      { status: 500 },
    );
  }
}
