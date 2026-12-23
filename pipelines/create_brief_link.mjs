#!/usr/bin/env node
/**
 * Sales Autonomy — Executive Diagnostic Readout Room Link Generator (/brief/<token>)
 *
 * P0 Upgrades:
 *   - Persists full diagnostic payloads (plus all 50-100 accounts for full CSV export,
 *     10-20 buying signals, 3 deep-dive account briefs, and tailored 90-Day Pilot Blueprint)
 *     into Supabase `public.diagnostic_briefs` keyed by a short opaque token (`brf_<24 chars>`),
 *     eliminating 6,500+ character URL path limits!
 *   - Consumes real CRM Gap Scorecards from `compute_crm_gap_scorecard.mjs` via `--scorecard`
 *     instead of hardcoding `--missed-pct 68`.
 *   - Generates vertical-specific scope bullets & signal subtitles (zero healthcare copy bleed).
 *   - Supports `--offline-token` legacy HMAC-SHA256 compact token fallback when Supabase is absent.
 *
 * Usage:
 *   node pipelines/create_brief_link.mjs \
 *     --input ./out/live_proof_healthcare_v2/accounts.json \
 *     --client "Acme Health" \
 *     [--scorecard ./out/live_proof_healthcare_v2/crm_gap_scorecard.json] \
 *     [--vertical HEALTHCARE_GROUPS] \
 *     [--loom "https://www.loom.com/share/example"] \
 *     [--tier 2500|999] \
 *     [--pilot-price 20000] \
 *     [--ttl-days 30] \
 *     [--offline-token]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { curlRequest, loadProjectEnv } from './lib/http_client.mjs';
import { cleanRootDomain } from './lib/domain_resolver.mjs';
import { scanObjectForPii } from './qa_audit.mjs';
import { computeAccountSignalScore } from './vertical_factory.mjs';

const HIGH_INTENT_SIGNALS = new Set([
  'ownership_rollup_changed',
  'de_novo_clinic_30d',
  'de_novo_clinic_90d',
  'high_value_permit_1m_plus',
  'commercial_permit_filed',
  'federal_award_1m_plus',
  'active_federal_award',
  'ats_stack_detected',
  'carrier_identified_scha',
  'active_hiring_page',
  'large_commercial_fleet',
]);

// Defensive failed-fit prose detector for legacy accounts where record_status was left "active"
export const FAILED_FIT_PROSE_RE =
  /\b(?:(?:(?:does|did|do)\s+not|(?:doesn|don|didn)'t)\s+(?:meet|match|qualify)|fails?\s+(?:buyer\s+)?fit|failed\s+(?:buyer\s+)?fit|out[\s_-]+of[\s_-]+fit|not\s+a\s+(?:qualifying\s+)?fit|disqualified|excluded\s+under)\b|\bexcluded\s*:/i;

const ELIGIBLE_BRIEF_STATUSES = new Set(['active', 'acquired']);

export function isEligibleBriefAccount(acct) {
  if (!acct || typeof acct !== 'object') return false;

  const status = String(acct.record_status || 'active').trim().toLowerCase();
  if (!ELIGIBLE_BRIEF_STATUSES.has(status)) {
    return false;
  }

  if (acct.fit_passed === false) {
    return false;
  }

  const exclusionReason = String(acct.exclusion_reason || '').trim();
  if (exclusionReason && !/^(?:none|null|n\/a)$/i.test(exclusionReason)) {
    return false;
  }

  const fitText = String(acct.fit_rule_passed || '').trim();
  if (fitText && FAILED_FIT_PROSE_RE.test(fitText)) {
    return false;
  }

  return true;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const key = token.slice(2, eqIdx);
      const val = token.slice(eqIdx + 1);
      if (key) args[key] = val;
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

export function getBriefSigningSecret() {
  return (
    process.env.SA_VAULT_MASTER_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'sa-brief-local-dev-secret'
  );
}

export function signBriefToken(payload, secret = getBriefSigningSecret()) {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload, 'utf8')
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyBriefToken(tokenOrUrl, secret = getBriefSigningSecret(), nowMs = Date.now()) {
  if (!tokenOrUrl || typeof tokenOrUrl !== 'string') {
    return { valid: false, reason: 'missing_token' };
  }

  let token = tokenOrUrl.trim();
  const briefIdx = token.lastIndexOf('/brief/');
  if (briefIdx !== -1) {
    token = token.slice(briefIdx + '/brief/'.length).split(/[?#]/)[0];
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'malformed_token' };
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload, 'utf8')
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'invalid_signature' };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, reason: 'invalid_payload_json' };
  }

  if (typeof payload.exp === 'number') {
    const expMs = payload.exp > 1e12 ? payload.exp : payload.exp * 1000;
    if (nowMs > expMs) {
      return { valid: false, reason: 'expired', payload };
    }
  }

  return { valid: true, payload };
}

function validateOptionalHttpUrl(raw, label) {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid ${label} URL: ${trimmed}`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${label} URL must use http or https: ${trimmed}`);
  }
  return parsed.toString();
}

export function getVerticalCopyTemplate(verticalRaw, verifiedCount = 500) {
  const v = String(verticalRaw || '').toUpperCase();
  if (v.includes('FLEET') || v.includes('TRUCK') || v.includes('FREIGHT')) {
    return {
      sourceLabel: 'U.S. DOT FMCSA Filing',
      signalsSubtitle: 'Fleet size tiers, hazmat authority, active driver hiring',
      scopeBullets: [
        `Complete ${Math.max(500, verifiedCount).toLocaleString()}+ commercial fleet universe filtered by verified DOT power units, cargo focus, and live corporate domains.`,
        'Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace flagging fleet expansions and carrier updates.',
        'Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.',
        'Integrated Professional Services SOW with zero Sales Autonomy-hosted personal contact data.',
        '30-day free record replacement guarantee on any carrier missing your written criteria.',
      ],
    };
  }
  if (v.includes('GOV') || v.includes('FEDERAL') || v.includes('DEFENSE')) {
    return {
      sourceLabel: 'USAspending Award Filing',
      signalsSubtitle: 'Active federal awards, 6–18 mo renewal windows, agency buyers',
      scopeBullets: [
        `Complete ${Math.max(500, verifiedCount).toLocaleString()}+ active federal contractor table anchored on UEI, NAICS, award value, and upcoming contract end dates.`,
        'Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace for new awards and 6–18 month renewal windows.',
        'Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.',
        'Integrated Professional Services SOW with zero Sales Autonomy-hosted personal contact data.',
        '30-day free record replacement guarantee on any contractor missing your written criteria.',
      ],
    };
  }
  if (v.includes('PERMIT') || v.includes('TRADE') || v.includes('CONSTRUCT')) {
    return {
      sourceLabel: 'Municipal Commercial Permit',
      signalsSubtitle: '$250K+ commercial permits, buildouts, active contractor filings',
      scopeBullets: [
        `Complete ${Math.max(500, verifiedCount).toLocaleString()}+ commercial contractor & buildout operator table backed by issued municipal permit filings and live domains.`,
        'Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace whenever a new $250K+ commercial permit issues.',
        'Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.',
        'Integrated Professional Services SOW with zero Sales Autonomy-hosted personal contact data.',
        '30-day free record replacement guarantee on any contractor missing your written criteria.',
      ],
    };
  }
  if (v.includes('BENEFIT') || v.includes('5500') || v.includes('HR')) {
    return {
      sourceLabel: 'DOL Form 5500 Filing',
      signalsSubtitle: 'Audited headcount, Schedule A carrier/broker, renewal windows',
      scopeBullets: [
        `Complete ${Math.max(500, verifiedCount).toLocaleString()}+ mid-market employer universe anchored on IRS EIN, audited Form 5500 headcount, Schedule A Part 1 broker, and renewal month.`,
        'Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace as employers enter pre-renewal windows.',
        'Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.',
        'Integrated Professional Services SOW with zero Sales Autonomy-hosted personal contact data.',
        '30-day free record replacement guarantee on any employer missing your written criteria.',
      ],
    };
  }
  if (v.includes('K12') || v.includes('SCHOOL') || v.includes('TECH') || v.includes('ATS')) {
    return {
      sourceLabel: 'NCES Directory & Careers Portal',
      signalsSubtitle: 'Live ATS/HR platforms, LMS/SIS stack, active open-role hiring',
      scopeBullets: [
        `Complete ${Math.max(500, verifiedCount).toLocaleString()}+ active K-12 district & employer directory with live 2-hop ATS/LMS fingerprints and open-role counts.`,
        'Weekly Monday delta sync into your HubSpot, Salesforce, or Clay workspace when a target switches career platforms or ramps hiring.',
        'Client-direct BYOK contact lookup wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.',
        'Integrated Professional Services SOW with zero Sales Autonomy-hosted personal contact data.',
        '30-day free record replacement guarantee on any organization missing your written criteria.',
      ],
    };
  }
  // Healthcare & default custom vertical
  const isHealth = v.includes('HEALTH') || v.includes('CLINIC') || v.includes('DENTAL') || v.includes('ABA');
  return {
    sourceLabel: isHealth ? 'CMS NPPES Type-2 Filing' : 'Public Filing Proof',
    signalsSubtitle: isHealth
      ? 'De novo 30/90d openings, ownership rollups, active hiring'
      : 'Verified corporate expansion, tech, and hiring signals',
    scopeBullets: [
      isHealth
        ? `Complete ${Math.max(400, verifiedCount).toLocaleString()}+ multi-site clinic group parent rollup with live domains, exact site counts, hospital exclusions, and CMS source links.`
        : `Complete ${Math.max(500, verifiedCount).toLocaleString()}+ verified parent-company universe built to your exact fit rules with direct public source links.`,
      'Weekly Monday signal delta sync directly into your client-owned HubSpot, Salesforce, or Clay workspace.',
      'Client-direct BYOK enrichment wired inside your own workspace under CCPA § 1798.140(ag) Service-Provider terms.',
      'Integrated Professional Services SOW with zero Sales Autonomy-hosted personal contact data and zero PHI.',
      '30-day free record replacement guarantee on any account missing your written criteria.',
    ],
  };
}

function sanitizeCorporateSampleAccount(acct, scored) {
  const fit = acct.custom_fit_fields || {};
  const domain = acct.domain ? cleanRootDomain(acct.domain) : null;
  const rawStates = [
    ...(Array.isArray(acct.operating_states) ? acct.operating_states : []),
    ...String(fit.linked_states || '').split(/[;,|]+/),
  ];
  const operatingStates = Array.from(
    new Set(
      rawStates
        .map((s) => String(s || '').trim().toUpperCase())
        .filter((s) => /^[A-Z]{2}$/.test(s)),
    ),
  )
    .sort()
    .slice(0, 8);

  const hqCity = String(acct.hq_city || '').trim() || null;
  const hqState = String(acct.hq_state || '').trim().toUpperCase() || null;

  const specialtyRaw =
    fit.specialty ||
    fit.clinical_specialty ||
    fit.primary_taxonomy ||
    fit.primary_agency ||
    fit.cargo_types ||
    fit.work_scope ||
    fit.current_ats ||
    null;
  const specialty = specialtyRaw ? String(specialtyRaw).trim().slice(0, 64) : null;

  const signalEvents = Array.isArray(acct.signal_events) && acct.signal_events.length > 0
    ? acct.signal_events.slice(0, 4)
    : (scored?.signal_events || []).slice(0, 4);

  const rawFactClean = String(acct.raw_fact || '').replace(/\s+/g, ' ').trim();
  const rawFact =
    rawFactClean.length > 180 ? `${rawFactClean.slice(0, 177).trimEnd()}...` : rawFactClean;

  const sample = {
    external_account_id: String(acct.external_account_id || '').trim() || undefined,
    parent_company: String(acct.parent_company || '').trim().slice(0, 96),
    domain,
    hq_city: hqCity,
    hq_state: hqState,
    operating_states: operatingStates,
    location_count: Math.max(1, Number(acct.location_count) || 1),
    ...(specialty ? { specialty } : {}),
    target_buyer_titles: Array.isArray(acct.target_buyer_titles) ? acct.target_buyer_titles.slice(0, 4) : [],
    team_page_url: acct.team_page_url ? String(acct.team_page_url).trim() : null,
    priority_score: Number(scored?.priority_score ?? acct.priority_score ?? 80),
    signal_events: signalEvents,
    raw_fact: rawFact,
    fit_rule_passed: String(acct.fit_rule_passed || '').trim().slice(0, 180),
    custom_fit_fields: fit,
    custom_fit_evidence: acct.custom_fit_evidence || {},
    source_url: acct.source_url ? String(acct.source_url).trim() : null,
    confidence_status: String(acct.confidence_status || 'verified'),
    record_status: String(acct.record_status || 'active'),
    last_checked_at: acct.last_checked_at || new Date().toISOString(),
  };

  const piiHits = scanObjectForPii(sample);
  if (piiHits.length > 0) {
    throw new Error(
      `Refused to embed account "${sample.parent_company}" in brief payload due to PII guard: ${piiHits.join('; ')}`,
    );
  }
  return sample;
}

function buildBuyingSignalsList(ranked, sourceLabel) {
  const out = [];
  for (const { acct, scored } of ranked) {
    const events = (scored.signal_events || []).filter((e) => HIGH_INTENT_SIGNALS.has(e));
    if (events.length === 0 && out.length >= 10) continue;
    out.push({
      account_id: acct.external_account_id || `sig_${out.length + 1}`,
      parent_company: acct.parent_company,
      domain: acct.domain ? cleanRootDomain(acct.domain) : null,
      hq: [acct.hq_city, acct.hq_state].filter(Boolean).join(', ') || 'United States',
      signal_tag: (events[0] || scored.signal_events?.[0] || 'verified_fit_account').replace(/_/g, ' '),
      observed_fact: String(acct.raw_fact || '').trim().slice(0, 200),
      priority_score: scored.priority_score,
      source_label: sourceLabel,
      source_url: acct.source_url || null,
      detected_at: String(acct.last_checked_at || new Date().toISOString()).slice(0, 10),
    });
    if (out.length >= 20) break;
  }
  return out;
}

function buildThreeAccountBriefs(ranked, verticalLabel) {
  return ranked.slice(0, 3).map(({ acct, scored }, idx) => {
    const fit = acct.custom_fit_fields || {};
    const evidence = acct.custom_fit_evidence || {};
    const verifiedAttributes = Object.entries(fit)
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() && String(v).toLowerCase() !== 'not_verified')
      .slice(0, 5)
      .map(([k, v]) => ({
        label: k.replace(/_/g, ' '),
        value: typeof v === 'object' && v && 'value' in v ? String(v.value) : String(v),
        proof_url: evidence[k]?.proof_url || acct.source_url || null,
      }));

    return {
      rank: idx + 1,
      parent_company: acct.parent_company,
      domain: acct.domain ? cleanRootDomain(acct.domain) : null,
      hq: [acct.hq_city, acct.hq_state].filter(Boolean).join(', ') || 'United States',
      location_count: Math.max(1, Number(acct.location_count || 1)),
      priority_score: scored.priority_score,
      why_now: String(acct.raw_fact || '').trim(),
      fit_summary: String(acct.fit_rule_passed || '').trim(),
      recommended_buyers: Array.isArray(acct.target_buyer_titles) ? acct.target_buyer_titles.slice(0, 3) : [],
      team_page_url: acct.team_page_url || null,
      source_url: acct.source_url || null,
      verified_attributes: verifiedAttributes,
      outreach_angle: `Reference their ${Math.max(1, Number(acct.location_count || 1))}-site ${verticalLabel} footprint and verified ${(scored.signal_events?.[0] || 'operating').replace(/_/g, ' ')} trigger directly with the ${(acct.target_buyer_titles || ['VP of Operations'])[0]}.`,
    };
  });
}

function buildPilotBlueprint(verticalLabel, stackPreference = 'HubSpot / Salesforce / Clay') {
  return [
    {
      phase: 'Weeks 1–2 · Universe Rollup & CRM Hygiene',
      detail: `Ingest full ${verticalLabel} territory, suppress existing customer domains, merge duplicate LLCs under immutable parent IDs, and run pre-delivery QA.`,
    },
    {
      phase: 'Weeks 3–6 · Live Signal Routing & BYOK Wiring',
      detail: `Provision non-destructive custom fields in ${stackPreference}, enable weekly Monday SHA-256 delta syncs, and connect client-owned BYOK enrichment keys under CCPA § 1798.140(ag).`,
    },
    {
      phase: 'Weeks 7–12 · Signal Calibration & Monthly Lift Audit',
      detail: 'Measure rep reply/meeting lift on signal-triggered accounts vs. static control accounts and tune scoring weights for Q2 expansion.',
    },
  ];
}

export function buildBriefPayload({
  accounts,
  clientName,
  vertical,
  loomUrl,
  diagnosticTier = '2500',
  pilotPrice = 20000,
  missedPct = null,
  scorecard = null,
  ttlDays = 30,
  maxAccounts = 8,
  acvUsd = 35000,
  pipelineUsdOverride = null,
  paymentUrl,
  qaBookingUrl,
  stackPreference = 'HubSpot / Salesforce / Clay',
  now = new Date(),
}) {
  if (!Array.isArray(accounts) || accounts.length === 0) {
    throw new Error('Input diagnostic file contains zero accounts.');
  }

  const tier = String(diagnosticTier) === '999' ? '999' : '2500';
  const creditApplied = tier === '999' ? 0 : 2500;
  const cleanPilotPrice = Math.max(0, Math.round(Number(pilotPrice) || 20000));
  const netPilotPrice = Math.max(0, cleanPilotPrice - creditApplied);
  const cleanTtlDays = Math.max(1, Math.round(Number(ttlDays) || 30));
  const sampleCap = Math.max(1, Math.min(20, Math.round(Number(maxAccounts) || 8)));

  const nowDate = now instanceof Date ? now : new Date(now);
  const preparedDate = nowDate.toISOString().slice(0, 10);
  const exp = Math.floor(nowDate.getTime() / 1000) + cleanTtlDays * 86400;

  const eligibleAccounts = accounts.filter((acct) => isEligibleBriefAccount(acct));
  if (eligibleAccounts.length === 0) {
    throw new Error(
      'Input diagnostic file contains zero eligible in-fit active accounts (all rows were out_of_fit, closed, or failed buyer fit).',
    );
  }

  const scoredEntries = eligibleAccounts.map((acct) => {
    const scored =
      acct.score_breakdown && Array.isArray(acct.signal_events)
        ? {
            priority_score: Number(acct.priority_score ?? 80),
            signal_events: acct.signal_events,
            score_breakdown: acct.score_breakdown,
          }
        : computeAccountSignalScore(acct, nowDate);
    return { acct, scored };
  });

  const verifiedEntries = scoredEntries.filter(
    ({ acct }) =>
      String(acct.confidence_status || '').toLowerCase() === 'verified' &&
      Boolean(acct.source_url) &&
      Boolean(acct.domain),
  );
  const pool = verifiedEntries.length > 0 ? verifiedEntries : scoredEntries;

  const activeBuyingSignals = pool.filter(({ scored }) =>
    (scored.signal_events || []).some((e) => HIGH_INTENT_SIGNALS.has(e)),
  ).length;
  const verifiedParentAccounts = scorecard?.verified_parent_accounts ?? (verifiedEntries.length > 0 ? verifiedEntries.length : pool.length);

  // Use real CRM gap scorecard when supplied; avoid silent fake 68% default
  const isMeasuredGap = Boolean(scorecard && typeof scorecard.missed_by_current_stack_pct === 'number');
  const resolvedMissedPct = isMeasuredGap
    ? Math.max(0, Math.min(100, Math.round(scorecard.missed_by_current_stack_pct)))
    : missedPct !== null && Number.isFinite(Number(missedPct))
      ? Math.max(0, Math.min(100, Math.round(Number(missedPct))))
      : null;

  const missedCount = isMeasuredGap
    ? Number(scorecard.missed_accounts_count)
    : resolvedMissedPct !== null
      ? Math.round((verifiedParentAccounts * resolvedMissedPct) / 100)
      : 0;

  const estimatedPipelineUsd =
    pipelineUsdOverride !== null && Number.isFinite(Number(pipelineUsdOverride))
      ? Math.max(0, Math.round(Number(pipelineUsdOverride)))
      : scorecard?.estimated_pipeline_usd !== undefined
        ? Math.max(0, Math.round(Number(scorecard.estimated_pipeline_usd)))
        : resolvedMissedPct !== null
          ? Math.max(
              25000,
              Math.round((verifiedParentAccounts * (resolvedMissedPct / 100) * acvUsd * 0.25) / 5000) * 5000,
            )
          : Math.max(25000, Math.round((verifiedParentAccounts * acvUsd * 0.2) / 5000) * 5000);

  const ranked = [...pool].sort((a, b) => {
    const aHasDom = a.acct.domain ? 1 : 0;
    const bHasDom = b.acct.domain ? 1 : 0;
    return (
      bHasDom - aHasDom ||
      b.scored.priority_score - a.scored.priority_score ||
      (Number(b.acct.location_count) || 1) - (Number(a.acct.location_count) || 1) ||
      String(a.acct.parent_company || '').localeCompare(String(b.acct.parent_company || ''))
    );
  });

  const resolvedVertical =
    String(vertical || eligibleAccounts[0]?.vertical || accounts[0]?.vertical || 'CUSTOM_VERTICAL').trim() || 'CUSTOM_VERTICAL';
  const verticalCopy = getVerticalCopyTemplate(resolvedVertical, verifiedParentAccounts);

  const sampleAccounts = ranked
    .slice(0, sampleCap)
    .map(({ acct, scored }) => sanitizeCorporateSampleAccount(acct, scored));
  const fullAccounts = ranked
    .slice(0, 150)
    .map(({ acct, scored }) => sanitizeCorporateSampleAccount(acct, scored));

  const buyingSignals = buildBuyingSignalsList(ranked, verticalCopy.sourceLabel);
  const accountBriefs = buildThreeAccountBriefs(ranked, resolvedVertical);
  const pilotBlueprint = buildPilotBlueprint(resolvedVertical, stackPreference);

  const payload = {
    client_name: String(clientName).trim(),
    vertical: resolvedVertical,
    prepared_date: preparedDate,
    exp,
    ...(loomUrl ? { loom_url: loomUrl } : {}),
    diagnostic_tier: tier,
    credit_applied: creditApplied,
    pilot_price: cleanPilotPrice,
    net_pilot_price: netPilotPrice,
    source_label: verticalCopy.sourceLabel,
    signals_subtitle: verticalCopy.signalsSubtitle,
    scope_bullets: verticalCopy.scopeBullets,
    crm_gap_measured: isMeasuredGap,
    metrics: {
      verified_parent_accounts: verifiedParentAccounts,
      missed_by_current_crm_count: missedCount,
      missed_by_current_stack_pct: resolvedMissedPct,
      crm_rows_audited: scorecard?.crm_rows_analyzed ?? null,
      active_buying_signals: activeBuyingSignals > 0 ? activeBuyingSignals : buyingSignals.length,
      estimated_pipeline_usd: estimatedPipelineUsd,
      total_exportable_accounts: fullAccounts.length,
    },
    sample_accounts: sampleAccounts,
    buying_signals: buyingSignals,
    account_briefs: accountBriefs,
    pilot_blueprint: pilotBlueprint,
    ...(paymentUrl ? { payment_url: paymentUrl } : {}),
    ...(qaBookingUrl ? { qa_booking_url: qaBookingUrl } : {}),
  };

  // Final fail-closed PII audit over both payload and fullAccounts
  const payloadPii = scanObjectForPii(payload);
  if (payloadPii.length > 0) {
    throw new Error(`Brief payload failed zero-PII compliance audit: ${payloadPii.join('; ')}`);
  }
  const fullPii = scanObjectForPii(fullAccounts);
  if (fullPii.length > 0) {
    throw new Error(`Full exportable accounts failed zero-PII compliance audit: ${fullPii.join('; ')}`);
  }

  return { payload, fullAccounts };
}

async function persistBriefToSupabase({ payload, fullAccounts, tenantId = null }) {
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey || baseUrl.includes('localhost:54321')) {
    return null;
  }

  const shortToken = `brf_${crypto.randomBytes(18).toString('base64url')}`;
  const expiresAt = new Date(payload.exp * 1000).toISOString();
  const row = {
    token_id: shortToken,
    tenant_id: tenantId,
    client_name: payload.client_name,
    vertical: payload.vertical,
    diagnostic_tier: payload.diagnostic_tier,
    payload,
    full_accounts: fullAccounts,
    expires_at: expiresAt,
  };

  const url = `${baseUrl}/rest/v1/diagnostic_briefs`;
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };

  let ok = false;
  let status = 0;
  let text = '';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify([row]),
      signal: AbortSignal.timeout(15_000),
    });
    ok = res.ok;
    status = res.status;
    text = await res.text();
  } catch {
    const fallback = await curlRequest(url, {
      method: 'POST',
      headers,
      body: JSON.stringify([row]),
      timeoutSec: 15,
    });
    ok = fallback.ok;
    status = fallback.status;
    text = fallback.text;
  }

  if (!ok) {
    return { saved: false, error: `Supabase HTTP ${status}: ${text.slice(0, 200)}` };
  }
  return { saved: true, token: shortToken };
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));

  if (args.verify) {
    const res = verifyBriefToken(String(args.verify));
    console.log(JSON.stringify(res, null, 2));
    if (!res.valid) process.exit(1);
    return;
  }

  if (!args.input || !args.client) {
    console.error(
      'Usage: node pipelines/create_brief_link.mjs --input <accounts.json> --client "<Client Name>" [--scorecard <crm_gap_scorecard.json>] [--vertical NAME] [--loom <url>] [--tier 2500|999] [--pilot-price 20000] [--missed-pct N] [--ttl-days 30] [--base-url https://www.salesautonomy.com] [--offline-token]',
    );
    process.exit(1);
  }

  const tierArg = args.tier !== undefined ? String(args.tier).trim() : '2500';
  if (tierArg !== '2500' && tierArg !== '999') {
    throw new Error(`Invalid --tier "${tierArg}". Must be 2500 or 999.`);
  }

  const inputPath = path.resolve(String(args.input));
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Diagnostic accounts JSON not found: ${inputPath}`);
  }

  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const accounts = Array.isArray(raw) ? raw : Array.isArray(raw.accounts) ? raw.accounts : [];

  let scorecard = null;
  if (args.scorecard) {
    const scPath = path.resolve(String(args.scorecard));
    if (!fs.existsSync(scPath)) throw new Error(`Scorecard file not found: ${scPath}`);
    scorecard = JSON.parse(fs.readFileSync(scPath, 'utf8'));
  }

  const loomUrl = validateOptionalHttpUrl(args.loom, 'loom');
  const paymentUrl = validateOptionalHttpUrl(args['payment-url'], 'payment-url');
  const qaBookingUrl = validateOptionalHttpUrl(args['qa-booking-url'], 'qa-booking-url');

  const { payload, fullAccounts } = buildBriefPayload({
    accounts,
    clientName: String(args.client),
    vertical: args.vertical ? String(args.vertical) : undefined,
    loomUrl,
    diagnosticTier: tierArg,
    pilotPrice: args['pilot-price'] !== undefined ? Number(args['pilot-price']) : 20000,
    missedPct: args['missed-pct'] !== undefined ? Number(args['missed-pct']) : null,
    scorecard,
    ttlDays: args['ttl-days'] !== undefined ? Number(args['ttl-days']) : 30,
    maxAccounts: args['max-accounts'] !== undefined ? Number(args['max-accounts']) : 8,
    acvUsd: args.acv !== undefined ? Number(args.acv) : 35000,
    pipelineUsdOverride: args['pipeline-usd'] !== undefined ? Number(args['pipeline-usd']) : null,
    paymentUrl,
    qaBookingUrl,
    stackPreference: args.stack ? String(args.stack) : 'HubSpot / Salesforce / Clay',
  });

  const baseUrl = String(
    args['base-url'] || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.salesautonomy.com',
  ).replace(/\/+$/, '');

  let token = null;
  let storageMode = 'signed_compact_token';
  let storageWarning = null;

  if (!args['offline-token']) {
    const stored = await persistBriefToSupabase({
      payload,
      fullAccounts,
      tenantId: args.tenant ? String(args.tenant) : null,
    });
    if (stored?.saved && stored.token) {
      token = stored.token;
      storageMode = 'supabase_short_token';
    } else if (stored?.error) {
      storageWarning = stored.error;
    }
  }

  if (!token) {
    // Keep offline compact token strictly under HTTP URL & MAX_TOKEN_LENGTH limits (<8KB)
    let compactPayload = {
      ...payload,
      sample_accounts: payload.sample_accounts.slice(0, 6).map((a) => ({
        external_account_id: a.external_account_id,
        parent_company: a.parent_company,
        domain: a.domain,
        hq_city: a.hq_city,
        hq_state: a.hq_state,
        operating_states: (a.operating_states || []).slice(0, 6),
        location_count: a.location_count,
        ...(a.specialty ? { specialty: a.specialty } : {}),
        priority_score: a.priority_score,
        raw_fact: String(a.raw_fact || '').slice(0, 140),
        source_url: a.source_url,
      })),
      buying_signals: payload.buying_signals.slice(0, 6).map((s) => ({
        account_id: s.account_id,
        parent_company: s.parent_company,
        domain: s.domain,
        hq: s.hq,
        signal_tag: s.signal_tag,
        observed_fact: String(s.observed_fact || '').slice(0, 120),
        priority_score: s.priority_score,
        source_label: s.source_label,
        source_url: s.source_url,
        detected_at: s.detected_at,
      })),
      account_briefs: payload.account_briefs.slice(0, 3).map((b) => ({
        rank: b.rank,
        parent_company: b.parent_company,
        domain: b.domain,
        hq: b.hq,
        location_count: b.location_count,
        priority_score: b.priority_score,
        why_now: String(b.why_now || '').slice(0, 140),
        fit_summary: String(b.fit_summary || '').slice(0, 120),
        recommended_buyers: (b.recommended_buyers || []).slice(0, 3),
        team_page_url: b.team_page_url,
        source_url: b.source_url,
        verified_attributes: (b.verified_attributes || []).slice(0, 2),
        outreach_angle: String(b.outreach_angle || '').slice(0, 140),
      })),
    };
    token = signBriefToken(compactPayload);
    if (token.length > 7500) {
      compactPayload = {
        ...compactPayload,
        buying_signals: compactPayload.buying_signals.slice(0, 4),
        account_briefs: compactPayload.account_briefs.slice(0, 2),
      };
      token = signBriefToken(compactPayload);
    }
    if (token.length > 7500) {
      delete compactPayload.account_briefs;
      delete compactPayload.buying_signals;
      compactPayload.sample_accounts = compactPayload.sample_accounts.slice(0, 5);
      token = signBriefToken(compactPayload);
    }
  }

  const briefUrl = `${baseUrl}/brief/${token}`;
  const csvDownloadUrl = `${baseUrl}/api/brief/${token}/csv`;

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        storage_mode: storageMode,
        ...(storageWarning ? { storage_warning: storageWarning } : {}),
        client_name: payload.client_name,
        vertical: payload.vertical,
        prepared_date: payload.prepared_date,
        expires_at: new Date(payload.exp * 1000).toISOString(),
        diagnostic_tier: payload.diagnostic_tier,
        credit_applied: payload.credit_applied,
        pilot_price: payload.pilot_price,
        net_pilot_price: payload.net_pilot_price,
        crm_gap_measured: payload.crm_gap_measured,
        metrics: payload.metrics,
        embedded_sample_accounts: payload.sample_accounts.length,
        buying_signals_count: payload.buying_signals.length,
        account_briefs_count: payload.account_briefs.length,
        exportable_accounts_count: fullAccounts.length,
        token_length: token.length,
        brief_url: briefUrl,
        csv_download_url: csvDownloadUrl,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Failed to issue brief link:', err.message);
    process.exit(1);
  });
}
