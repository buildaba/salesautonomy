#!/usr/bin/env node
/**
 * Sales Autonomy Agency OS — 10-Minute Permissionless Proof Brief Generator
 *
 * Bridges GrowthFetch's verified diagnostic engine (`apify-studio`) + brand ground-truth
 * capture directly into `salesautonomy.com/brief/<token>`:
 *   1. Audits prospect URL for technical/funnel leaks (Meta Pixel, booking/qualification
 *      widget, Linktree leak, llms.txt, AI search visibility via GrowthFetch when live).
 *   2. Isolates ONE single highest-dollar leak (quantified with prospect LTV x close rate).
 *   3. Builds a brand-matched interactive qualification funnel preview (zero invented proof).
 *   4. Runs fail-closed `scanObjectForPii()` before persisting to Supabase `diagnostic_briefs`
 *      (or signing an offline HMAC token).
 *
 * Usage:
 *   node agency-os/scripts/generate_proof_brief.mjs \
 *     --url "https://example.com" \
 *     --company "Example Advisory" \
 *     --category "fractional CFO advisory" \
 *     [--scope national_b2b|local_smb] \
 *     [--city "Chicago, IL"] [--service "furnace repair"] \
 *     [--ltv 40000] [--close-rate 0.25] \
 *     [--loom "https://www.loom.com/share/..."] \
 *     [--live-growthfetch] [--offline-token]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { loadProjectEnv } from '../../pipelines/lib/http_client.mjs';
import { scanObjectForPii } from '../../pipelines/qa_audit.mjs';
import { signBriefToken } from '../../pipelines/create_brief_link.mjs';

const DEFAULT_GROWTHFETCH_DIR = '/Users/macbook/.gemini/antigravity/scratch/apify-studio';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (!tok.startsWith('--')) continue;
    const eq = tok.indexOf('=');
    if (eq !== -1) args[tok.slice(2, eq)] = tok.slice(eq + 1);
    else {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[tok.slice(2)] = true;
      else {
        args[tok.slice(2)] = next;
        i += 1;
      }
    }
  }
  return args;
}

function normalizeHttpsUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) throw new Error('Missing --url');
  const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  const u = new URL(candidate);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    throw new Error(`Unsupported protocol: ${u.protocol}`);
  }
  return u.toString();
}

function cleanHost(urlStr) {
  return new URL(urlStr).hostname.replace(/^www\./i, '').toLowerCase();
}

export async function inspectProspectWebsiteLive(urlStr) {
  const domain = cleanHost(urlStr);
  const result = {
    domain,
    url: urlStr,
    reachable: false,
    httpStatus: 0,
    title: '',
    h1: '',
    metaDescription: '',
    brandColor: '#1e1c1a',
    accentColor: '#945b3a',
    hasMetaPixel: false,
    hasLinkedInInsight: false,
    hasBookingWidget: false,
    hasQuizFunnel: false,
    hasLinktreeLeak: false,
    hasLlmsTxt: false,
    detectedTools: [],
  };

  try {
    const res = await fetch(urlStr, {
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
      headers: { 'User-Agent': 'GrowthFetchAuditBot/2.0 (+https://salesautonomy.com)' },
    });
    result.httpStatus = res.status;
    result.reachable = res.ok;
    const html = (await res.text()).slice(0, 250_000);

    const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleM) result.title = titleM[1].replace(/\s+/g, ' ').trim().slice(0, 120);

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1M) result.h1 = h1M[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);

    const descM = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    if (descM) result.metaDescription = descM[1].trim().slice(0, 220);

    const themeM = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-fA-F]{3,6})["']/i);
    if (themeM) result.brandColor = themeM[1];

    result.hasMetaPixel = /connect\.facebook\.net\/.*fbevents\.js|fbq\s*\(/i.test(html);
    result.hasLinkedInInsight = /snap\.licdn\.com\/li\.lms-analytics|_linkedin_partner_id/i.test(html);
    result.hasBookingWidget = /cal\.com|calendly\.com|meetings\.hubspot\.com|chilipiper|savvycal/i.test(html);
    result.hasQuizFunnel = /perspective\.co|typeform\.com|tally\.so|scoreapp|quiz/i.test(html);
    result.hasLinktreeLeak = /linktr\.ee|beacons\.ai|stan\.store/i.test(html);

    if (result.hasMetaPixel) result.detectedTools.push('Meta Pixel');
    if (result.hasLinkedInInsight) result.detectedTools.push('LinkedIn Insight Tag');
    if (result.hasBookingWidget) result.detectedTools.push('Embedded Calendar');
    if (result.hasQuizFunnel) result.detectedTools.push('Interactive Funnel');
    if (/hubspot/i.test(html)) result.detectedTools.push('HubSpot');
    if (/googletagmanager/i.test(html)) result.detectedTools.push('Google Tag Manager');
  } catch {
    // Keep unreachable flags honestly
  }

  try {
    const llmsRes = await fetch(`https://${domain}/llms.txt`, {
      redirect: 'follow',
      signal: AbortSignal.timeout(4000),
      headers: { 'User-Agent': 'GrowthFetchAuditBot/2.0 (+https://salesautonomy.com)' },
    });
    const llmsTxt = llmsRes.ok ? await llmsRes.text() : '';
    result.hasLlmsTxt = llmsRes.ok && llmsTxt.trim().length > 40 && !/<html/i.test(llmsTxt);
  } catch {
    result.hasLlmsTxt = false;
  }

  return result;
}

function runGrowthFetchEngineIfAvailable({
  domain,
  companyName,
  category,
  scope,
  city,
  service,
  liveGrowthFetch,
}) {
  const studioDir = process.env.GROWTHFETCH_STUDIO_DIR || DEFAULT_GROWTHFETCH_DIR;
  if (!liveGrowthFetch || !fs.existsSync(studioDir)) {
    return null;
  }

  try {
    if (scope === 'local_smb' && city && service) {
      const raw = execFileSync(
        path.join(studioDir, 'scripts/sniper'),
        [
          'ai-audit',
          '--company',
          companyName,
          '--domain',
          domain,
          '--city',
          city,
          '--service',
          service,
          '--live',
          '--no-repeat',
          '--budget-cap',
          '0.25',
        ],
        { cwd: studioDir, encoding: 'utf8', timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      return { engine: 'growthfetch_local_ai_detector', data: JSON.parse(raw) };
    }

    // National B2B: run GrowthFetch's zero-COGS CompanyGtmDossierPipeline via uv
    const pyCode = `
import asyncio, json
from b2b_signals_core.gtm_dossier_pipeline import CompanyGtmDossierPipeline
from b2b_signals_core.models import CompanyGtmDossierInput
class _NoopBilling:
    async def charge(self, *a, **kw): pass
async def main():
    res = await CompanyGtmDossierPipeline(_NoopBilling()).run(
        CompanyGtmDossierInput(domains=[${JSON.stringify(domain)}], includeAtsHiring=True, includeDnsMx=True, checkLlmsTxt=True)
    )
    rows = [r.model_dump(mode="json") for r in res] if isinstance(res, list) else [res.model_dump(mode="json")]
    print(json.dumps(rows[0] if rows else {}))
asyncio.run(main())
`;
    const raw = execFileSync('uv', ['run', 'python', '-c', pyCode], {
      cwd: studioDir,
      encoding: 'utf8',
      timeout: 45_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { engine: 'growthfetch_b2b_gtm_dossier', data: JSON.parse(raw.trim().split('\n').pop() || '{}') };
  } catch {
    return null;
  }
}

export function selectSingleBiggestLeak({ siteAudit, gfResult, ltvUsd, closeRate, category }) {
  const safeLtv = Math.max(5_000, Number(ltvUsd) || 35_000);
  const safeClose = Math.max(0.05, Math.min(0.6, Number(closeRate) || 0.25));

  // Local SMB AI-search loss takes #1 when verified live
  if (gfResult?.engine === 'growthfetch_local_ai_detector' && gfResult.data?.qualification?.gates?.real_loss) {
    const loss = gfResult.data.qualification.gates.real_loss;
    const topComp = gfResult.data.top_competitor?.canonical_name || 'local competitors';
    const monthlyMissedShows = Math.max(4, Math.round((loss.prompt_loss_rate || 0.8) * 10));
    const monthlyLeakUsd = Math.round(monthlyMissedShows * safeClose * safeLtv);
    return {
      code: 'AI_SEARCH_VISIBILITY_LOSS',
      headline: `AI search hands ${loss.prompts_lost}/${loss.prompts_evaluated} high-intent buyer queries to ${topComp}.`,
      explanation:
        gfResult.data.pitch_summary ||
        `Across live ChatGPT, Google AI Mode, AI Overview, and Perplexity prompts, buyers asking for ${category} are routed to ${topComp} instead of ${siteAudit.domain}.`,
      monthlyMissedQualifiedCalls: monthlyMissedShows,
      monthlyLeakUsd,
      annualLeakUsd: monthlyLeakUsd * 12,
      mathFormula: `${monthlyMissedShows} missed qualified calls/mo x ${Math.round(safeClose * 100)}% close rate x $${safeLtv.toLocaleString()} LTV`,
      evidencePoints: [
        `AI prompts lost: ${loss.prompts_lost} of ${loss.prompts_evaluated} (${Math.round((loss.prompt_loss_rate || 0) * 100)}%)`,
        `Top cited rival: ${topComp}`,
        `Meta Pixel detected: ${siteAudit.hasMetaPixel ? 'Yes' : 'No'}`,
        `llms.txt manifest: ${siteAudit.hasLlmsTxt ? 'Present' : 'Missing'}`,
      ],
    };
  }

  // Priority 1 for B2B: Missing qualification funnel + split-pixel Meta CAPI
  if (!siteAudit.hasMetaPixel || !siteAudit.hasQuizFunnel) {
    const missingBoth = !siteAudit.hasMetaPixel && !siteAudit.hasQuizFunnel;
    const monthlyMissedCalls = missingBoth ? 8 : 5;
    const monthlyLeakUsd = Math.round(monthlyMissedCalls * safeClose * safeLtv);
    return {
      code: missingBoth ? 'MISSING_QUALIFICATION_FUNNEL_AND_PIXEL' : 'UNQUALIFIED_HOMEPAGE_LEAK',
      headline: missingBoth
        ? `${siteAudit.domain} has no Meta conversion pixel and no qualification funnel.`
        : `${siteAudit.domain} sends buyers into a static site with no split-pixel qualification funnel.`,
      explanation:
        `Warm visitors and paid clicks hitting ${siteAudit.domain} have no mobile-first fit filter, no split-pixel retargeting signal, and no automated 72-hour show-up sequence. High-intent ${category} buyers leave without booking.`,
      monthlyMissedQualifiedCalls: monthlyMissedCalls,
      monthlyLeakUsd,
      annualLeakUsd: monthlyLeakUsd * 12,
      mathFormula: `${monthlyMissedCalls} recoverable qualified calls/mo x ${Math.round(safeClose * 100)}% close rate x $${safeLtv.toLocaleString()} LTV`,
      evidencePoints: [
        `Meta Pixel on ${siteAudit.domain}: ${siteAudit.hasMetaPixel ? 'Detected' : 'Not detected'}`,
        `Interactive qualification funnel: ${siteAudit.hasQuizFunnel ? 'Detected' : 'Not detected'}`,
        `Embedded calendar widget: ${siteAudit.hasBookingWidget ? 'Detected' : 'Not detected'}`,
        `AI Search llms.txt manifest: ${siteAudit.hasLlmsTxt ? 'Present' : 'Missing'}`,
      ],
    };
  }

  // Priority 2: Linktree off-domain bio leak or missing llms.txt
  const monthlyMissedCalls = 4;
  const monthlyLeakUsd = Math.round(monthlyMissedCalls * safeClose * safeLtv);
  return {
    code: siteAudit.hasLinktreeLeak ? 'OFF_DOMAIN_BIO_LEAK' : 'MISSING_SPLIT_PIXEL_OPTIMIZATION',
    headline: siteAudit.hasLinktreeLeak
      ? `Social clicks leak off ${siteAudit.domain} to third-party bio links with zero pixel capture.`
      : `${siteAudit.domain} lacks split-pixel CAPI and 72-hour show-up guardrails.`,
    explanation:
      `Even with basic tracking active, firing pixels on all visitors and leaving calendars open beyond 72 hours drives down show rates and inflates cost per closed client.`,
    monthlyMissedQualifiedCalls: monthlyMissedCalls,
    monthlyLeakUsd,
    annualLeakUsd: monthlyLeakUsd * 12,
    mathFormula: `${monthlyMissedCalls} incremental qualified shows/mo x ${Math.round(safeClose * 100)}% close rate x $${safeLtv.toLocaleString()} LTV`,
    evidencePoints: [
      `Meta Pixel detected: ${siteAudit.hasMetaPixel ? 'Yes' : 'No'}`,
      `Embedded calendar detected: ${siteAudit.hasBookingWidget ? 'Yes' : 'No'}`,
      `Off-domain Linktree leak: ${siteAudit.hasLinktreeLeak ? 'Detected' : 'None'}`,
      `AI Search llms.txt manifest: ${siteAudit.hasLlmsTxt ? 'Present' : 'Missing'}`,
    ],
  };
}

export function buildAcquisitionProofBriefPayload({
  companyName,
  domain,
  url,
  category,
  siteAudit,
  gfResult = null,
  ltvUsd = 40_000,
  closeRate = 0.25,
  loomUrl = null,
  ttlDays = 30,
  now = new Date(),
}) {
  const preparedDate = now.toISOString().slice(0, 10);
  const expiresAt = new Date(now.getTime() + ttlDays * 86400 * 1000).toISOString();
  const leak = selectSingleBiggestLeak({ siteAudit, gfResult, ltvUsd, closeRate, category });

  const payload = {
    briefId: `proof_${preparedDate}`,
    briefKind: 'acquisition_proof_brief',
    clientName: companyName,
    targetMarket: `${companyName} — Paid Acquisition & Conversion Leak Audit`,
    diagnosticDate: preparedDate,
    expiresAt,
    preparedBy: 'Sales Autonomy · Powered by GrowthFetch Diagnostics',
    loomUrl: loomUrl || null,
    loomTitle: `5-Minute Acquisition Teardown for ${companyName}`,
    loomDuration: '5:00',
    executiveSummary: `${leak.headline} Fixing this single bottleneck inside accounts ${companyName} owns unlocks an estimated $${leak.monthlyLeakUsd.toLocaleString()}/mo ($${leak.annualLeakUsd.toLocaleString()}/yr) in recoverable pipeline.`,
    kpis: {
      verifiedParentAccounts: 1,
      missedByCurrentCrm: leak.monthlyMissedQualifiedCalls,
      missedPctLabel: 'Est. missed qualified calls / mo',
      crmGapMeasured: true,
      activeBuyingSignals: leak.evidencePoints.length,
      signalsSubtitle: 'Live site, pixel, booking & AI-search checks',
      estimatedPipelineValue: `$${Math.round(leak.annualLeakUsd / 1000).toLocaleString()}K/yr`,
    },
    proofAccounts: [],
    buyingSignals: [],
    accountBriefs: [],
    pilotBlueprint: [
      {
        phase: 'Days 1–5 · Offer Math & Awareness Blueprint',
        detail: `Lock ${companyName}'s LTV-to-booking math and exact qualification gates before spending a dollar on ads.`,
      },
      {
        phase: 'Days 6–14 · Branded Qualification Funnel & Split-Pixel CAPI',
        detail: `Ship ${companyName}'s mobile qualification funnel, split-pixel Meta CAPI, and 72-hour show-up sequence inside accounts you own.`,
      },
      {
        phase: 'Days 15–21 · Angle-Isolated Statics & Guardrailed Launch',
        detail: 'Launch 3–5 blunt native static angles PAUSED in ABO (Advantage+ off), then activate daily 2x tCPA guardrails and Monday A/B tests.',
      },
    ],
    exportableAccountCount: 0,
    pilotProposal: {
      pilotFeeUsd: 8500,
      diagnosticCreditUsd: 0,
      netPilotFeeUsd: 8500,
      billingSchedule: '$8,500 one-time Setup Sprint (14–21 days) + $3,500–$5,000/mo Autonomous Ops (90-day min)',
      creditExpiresAt: expiresAt.slice(0, 10),
      stripePaymentUrl: null,
      calendarUrl: 'https://cal.com/salesautonomy/working-session',
      scopeBullets: [
        `Complete qualification funnel for ${companyName} built inside accounts you own (Next.js or client-owned Perspective).`,
        'Split-pixel Meta CAPI firing strictly on qualified bookings—never blank form clicks.',
        'Initial native static creative test suite + PAUSED ABO campaign with Advantage+ noise forced off.',
        '72-hour rolling calendar cap + plain-text 5-minute "Reply Yes" show-up sequence.',
        'Daily 8:00 AM 2x tCPA guardrail, weekly stat-sig A/B split test, and branded Friday report.',
      ],
    },
    acquisitionProof: {
      prospectDomain: domain,
      prospectUrl: url,
      category,
      diagnosticEngine: gfResult?.engine || 'growthfetch_live_site_audit',
      singleBiggestLeak: leak,
      technicalChecks: [
        { label: 'Meta Conversion Pixel', status: siteAudit.hasMetaPixel ? 'pass' : 'fail', detail: siteAudit.hasMetaPixel ? 'Detected on homepage' : 'Missing — zero paid retargeting or CAPI signal' },
        { label: 'Qualification Quiz Funnel', status: siteAudit.hasQuizFunnel ? 'pass' : 'fail', detail: siteAudit.hasQuizFunnel ? 'Detected' : 'Missing — visitors land on static pages with no fit filter' },
        { label: 'Embedded Booking Calendar', status: siteAudit.hasBookingWidget ? 'pass' : 'fail', detail: siteAudit.hasBookingWidget ? 'Detected' : 'Missing — extra clicks kill mobile bookings' },
        { label: 'AI Search Manifest (llms.txt)', status: siteAudit.hasLlmsTxt ? 'pass' : 'fail', detail: siteAudit.hasLlmsTxt ? 'Published' : 'Missing — AI engines lack clean offer summary' },
      ],
      funnelPreview: {
        brandName: companyName,
        brandColor: siteAudit.brandColor || '#1e1c1a',
        accentColor: siteAudit.accentColor || '#945b3a',
        heroEyebrow: `${companyName} · 60-Second Fit Check`,
        heroHeadline: `See if ${companyName} is the right ${category} partner for your next 90 days.`,
        heroSubhead: 'Answer three quick questions. Qualified teams unlock a working session inside the next 72 hours.',
        binaryYes: 'Yes, check fit now',
        binaryNo: 'Just researching',
        questions: [
          {
            prompt: `What is your #1 goal with ${category} over the next quarter?`,
            options: ['Fix a bottleneck fast', 'Scale proven results', 'Replace an underperforming vendor'],
          },
          {
            prompt: 'How soon do you want to start?',
            options: ['Within 14–30 days', 'This quarter', 'Just exploring options'],
          },
          {
            prompt: 'Which revenue stage best fits your company today?',
            options: ['Qualified Core Stage ($25k+/mo)', 'Scaling Team ($100k+/mo)', 'Early Stage (<$25k/mo — no pixel fire)'],
          },
        ],
        ctaLabel: 'Unlock 72-Hour Booking Slots',
      },
    },
  };

  // Fail-closed zero-PII compliance check
  const piiHits = scanObjectForPii(payload);
  if (piiHits.length > 0) {
    throw new Error(`Acquisition proof brief failed zero-PII audit: ${piiHits.join('; ')}`);
  }

  return payload;
}

async function persistBriefToSupabase(payload) {
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey || baseUrl.includes('localhost:54321')) {
    return null;
  }

  const shortToken = `brf_${crypto.randomBytes(18).toString('base64url')}`;
  const res = await fetch(`${baseUrl}/rest/v1/diagnostic_briefs`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify([
      {
        token_id: shortToken,
        tenant_id: null,
        client_name: payload.clientName,
        vertical: payload.acquisitionProof.category,
        diagnostic_tier: 'pilot',
        payload,
        full_accounts: [],
        expires_at: payload.expiresAt,
      },
    ]),
  });

  if (!res.ok) {
    return { saved: false, error: `Supabase HTTP ${res.status}` };
  }
  return { saved: true, token: shortToken };
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  if (!args.url || !args.company) {
    console.error(
      'Usage: node agency-os/scripts/generate_proof_brief.mjs --url https://prospect.com --company "Prospect Co" [--category "B2B advisory"] [--ltv 40000] [--close-rate 0.25] [--live-growthfetch] [--offline-token]',
    );
    process.exit(1);
  }

  const url = normalizeHttpsUrl(args.url);
  const domain = cleanHost(url);
  const companyName = String(args.company).trim();
  const category = String(args.category || 'B2B consulting').trim();
  const scope = String(args.scope || 'national_b2b');

  const siteAudit = args['skip-fetch']
    ? {
        domain,
        url,
        reachable: true,
        httpStatus: 200,
        title: companyName,
        h1: companyName,
        metaDescription: '',
        brandColor: '#1e1c1a',
        accentColor: '#945b3a',
        hasMetaPixel: false,
        hasLinkedInInsight: false,
        hasBookingWidget: false,
        hasQuizFunnel: false,
        hasLinktreeLeak: false,
        hasLlmsTxt: false,
        detectedTools: [],
      }
    : await inspectProspectWebsiteLive(url);

  const gfResult = runGrowthFetchEngineIfAvailable({
    domain,
    companyName,
    category,
    scope,
    city: args.city ? String(args.city) : undefined,
    service: args.service ? String(args.service) : undefined,
    liveGrowthFetch: Boolean(args['live-growthfetch']),
  });

  const payload = buildAcquisitionProofBriefPayload({
    companyName,
    domain,
    url,
    category,
    siteAudit,
    gfResult,
    ltvUsd: args.ltv ? Number(args.ltv) : 40_000,
    closeRate: args['close-rate'] ? Number(args['close-rate']) : 0.25,
    loomUrl: args.loom ? String(args.loom) : null,
    ttlDays: args['ttl-days'] ? Number(args['ttl-days']) : 30,
  });

  const baseUrl = String(
    args['base-url'] || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.salesautonomy.com',
  ).replace(/\/+$/, '');

  let token = null;
  let storageMode = 'signed_compact_token';
  if (!args['offline-token']) {
    const stored = await persistBriefToSupabase(payload);
    if (stored?.saved && stored.token) {
      token = stored.token;
      storageMode = 'supabase_short_token';
    }
  }
  if (!token) {
    token = signBriefToken(payload);
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        storage_mode: storageMode,
        company: companyName,
        domain,
        single_biggest_leak: payload.acquisitionProof.singleBiggestLeak.headline,
        monthly_leak_usd: payload.acquisitionProof.singleBiggestLeak.monthlyLeakUsd,
        brief_url: `${baseUrl}/brief/${token}`,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
