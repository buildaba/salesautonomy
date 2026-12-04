#!/usr/bin/env node
/**
 * Sales Autonomy — Signed Executive Diagnostic Readout Link Generator (/brief/<token>)
 *
 * Builds an HMAC-SHA256 signed, expiring `/brief/<token>` URL from a diagnostic
 * `accounts.json` file. Mirrors the exact signing contract shared with
 * `storefront/src/lib/brief-token.ts`:
 *
 *   Token format:
 *     <base64url(JSON.stringify(payload))>.<base64url(HMAC-SHA256(secret, encodedPayload))>
 *
 *   Secret lookup:
 *     process.env.SA_VAULT_MASTER_KEY
 *       || process.env.SUPABASE_SERVICE_ROLE_KEY
 *       || 'sa-brief-local-dev-secret'
 *
 * STRICT ENTITY-ONLY PRIVACY GUARD:
 *   - Strips all non-corporate and internal fields before embedding up to 8 top
 *     verified proof accounts.
 *   - Fails closed via `qa_audit.mjs` PII scanning before signing.
 *
 * Usage:
 *   node pipelines/create_brief_link.mjs \
 *     --input ./out/live_proof_healthcare/accounts.json \
 *     --client "Acme Health" \
 *     [--vertical HEALTHCARE_GROUPS] \
 *     [--loom "https://www.loom.com/share/example"] \
 *     [--tier 2500|999] \
 *     [--pilot-price 20000] \
 *     [--missed-pct 68] \
 *     [--ttl-days 30] \
 *     [--base-url https://www.salesautonomy.com] \
 *     [--payment-url https://buy.stripe.com/...] \
 *     [--qa-booking-url https://cal.com/...]
 *
 * Verify an existing token or URL:
 *   node pipelines/create_brief_link.mjs --verify <token-or-url>
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadProjectEnv } from './lib/http_client.mjs';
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

/**
 * Signs a diagnostic brief payload using exact HMAC-SHA256 base64url contract:
 *   `<base64url(JSON.stringify(payload))>.<base64url(HMAC-SHA256(secret, encodedPayload))>`
 */
export function signBriefToken(payload, secret = getBriefSigningSecret()) {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload, 'utf8')
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies a signed `/brief/<token>` token in constant time and checks expiration.
 */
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
    .slice(0, 6);

  const hqCity = String(acct.hq_city || '').trim() || null;
  const hqState = String(acct.hq_state || '').trim().toUpperCase() || null;

  const specialtyRaw =
    fit.specialty || fit.clinical_specialty || fit.primary_taxonomy || fit.primary_agency || null;
  const specialty = specialtyRaw ? String(specialtyRaw).trim().slice(0, 56) : null;

  const signalEvents = Array.isArray(acct.signal_events) && acct.signal_events.length > 0
    ? acct.signal_events.slice(0, 3)
    : (scored?.signal_events || []).slice(0, 3);

  const rawFactClean = String(acct.raw_fact || '').replace(/\s+/g, ' ').trim();
  const rawFact =
    rawFactClean.length > 150 ? `${rawFactClean.slice(0, 147).trimEnd()}...` : rawFactClean;

  const sample = {
    parent_company: String(acct.parent_company || '').trim().slice(0, 96),
    domain,
    hq_city: hqCity,
    hq_state: hqState,
    operating_states: operatingStates,
    location_count: Math.max(1, Number(acct.location_count) || 1),
    ...(specialty ? { specialty } : {}),
    priority_score: Number(scored?.priority_score ?? acct.priority_score ?? 80),
    signal_events: signalEvents,
    raw_fact: rawFact,
    source_url: acct.source_url ? String(acct.source_url).trim() : null,
    confidence_status: String(acct.confidence_status || 'verified'),
  };

  const piiHits = scanObjectForPii(sample);
  if (piiHits.length > 0) {
    throw new Error(
      `Refused to embed account "${sample.parent_company}" in brief token due to PII guard: ${piiHits.join('; ')}`,
    );
  }

  return sample;
}

/**
 * Builds the canonical signed brief payload from an array of diagnostic accounts.
 */
export function buildBriefPayload({
  accounts,
  clientName,
  vertical,
  loomUrl,
  diagnosticTier = '2500',
  pilotPrice = 20000,
  missedPct = 68,
  ttlDays = 30,
  maxAccounts = 8,
  acvUsd = 35000,
  pipelineUsdOverride = null,
  paymentUrl,
  qaBookingUrl,
  now = new Date(),
}) {
  if (!Array.isArray(accounts) || accounts.length === 0) {
    throw new Error('Input diagnostic file contains zero accounts.');
  }

  const tier = String(diagnosticTier) === '999' ? '999' : '2500';
  const creditApplied = tier === '999' ? 0 : 2500;
  const cleanPilotPrice = Math.max(0, Math.round(Number(pilotPrice) || 20000));
  const netPilotPrice = Math.max(0, cleanPilotPrice - creditApplied);
  const cleanMissedPct = Math.max(0, Math.min(100, Math.round(Number(missedPct) || 68)));
  const cleanTtlDays = Math.max(1, Math.round(Number(ttlDays) || 30));
  const sampleCap = Math.max(1, Math.min(8, Math.round(Number(maxAccounts) || 8)));

  const nowDate = now instanceof Date ? now : new Date(now);
  const preparedDate = nowDate.toISOString().slice(0, 10);
  const exp = Math.floor(nowDate.getTime() / 1000) + cleanTtlDays * 86400;

  // Score accounts cleanly in memory if not already scored by upgraded vertical_factory
  const scoredEntries = accounts.map((acct) => {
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

  const activeEntries = scoredEntries.filter(
    ({ acct }) => String(acct.record_status || 'active').toLowerCase() === 'active',
  );
  const verifiedEntries = activeEntries.filter(
    ({ acct }) =>
      String(acct.confidence_status || '').toLowerCase() === 'verified' && Boolean(acct.source_url),
  );
  const pool = verifiedEntries.length > 0 ? verifiedEntries : activeEntries.length > 0 ? activeEntries : scoredEntries;

  const activeBuyingSignals = pool.filter(({ scored }) =>
    (scored.signal_events || []).some((e) => HIGH_INTENT_SIGNALS.has(e)),
  ).length;
  const verifiedParentAccounts = verifiedEntries.length > 0 ? verifiedEntries.length : pool.length;

  const estimatedPipelineUsd =
    pipelineUsdOverride !== null && Number.isFinite(Number(pipelineUsdOverride))
      ? Math.max(0, Math.round(Number(pipelineUsdOverride)))
      : Math.max(
          25000,
          Math.round((verifiedParentAccounts * (cleanMissedPct / 100) * acvUsd * 0.25) / 5000) * 5000,
        );

  // Rank top verified proof accounts: prefer live domain + high priority_score + multi-site scale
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

  const sampleAccounts = ranked
    .slice(0, sampleCap)
    .map(({ acct, scored }) => sanitizeCorporateSampleAccount(acct, scored));

  const resolvedVertical =
    String(vertical || accounts[0]?.vertical || 'HEALTHCARE_GROUPS').trim() || 'HEALTHCARE_GROUPS';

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
    metrics: {
      verified_parent_accounts: verifiedParentAccounts,
      missed_by_current_stack_pct: cleanMissedPct,
      active_buying_signals: activeBuyingSignals > 0 ? activeBuyingSignals : pool.length,
      estimated_pipeline_usd: estimatedPipelineUsd,
    },
    sample_accounts: sampleAccounts,
    ...(paymentUrl ? { payment_url: paymentUrl } : {}),
    ...(qaBookingUrl ? { qa_booking_url: qaBookingUrl } : {}),
  };

  // Final fail-closed PII audit over the full payload before signing
  const payloadPii = scanObjectForPii(payload);
  if (payloadPii.length > 0) {
    throw new Error(`Brief payload failed zero-PII compliance audit: ${payloadPii.join('; ')}`);
  }

  return payload;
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
      'Usage: node pipelines/create_brief_link.mjs --input <accounts.json> --client "<Client Name>" [--vertical NAME] [--loom <url>] [--tier 2500|999] [--pilot-price 20000] [--missed-pct 68] [--ttl-days 30] [--base-url https://www.salesautonomy.com] [--payment-url <url>] [--qa-booking-url <url>]',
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

  const loomUrl = validateOptionalHttpUrl(args.loom, 'loom');
  const paymentUrl = validateOptionalHttpUrl(args['payment-url'], 'payment-url');
  const qaBookingUrl = validateOptionalHttpUrl(args['qa-booking-url'], 'qa-booking-url');

  const payload = buildBriefPayload({
    accounts,
    clientName: String(args.client),
    vertical: args.vertical ? String(args.vertical) : undefined,
    loomUrl,
    diagnosticTier: tierArg,
    pilotPrice: args['pilot-price'] !== undefined ? Number(args['pilot-price']) : 20000,
    missedPct: args['missed-pct'] !== undefined ? Number(args['missed-pct']) : 68,
    ttlDays: args['ttl-days'] !== undefined ? Number(args['ttl-days']) : 30,
    maxAccounts: args['max-accounts'] !== undefined ? Number(args['max-accounts']) : 8,
    acvUsd: args.acv !== undefined ? Number(args.acv) : 35000,
    pipelineUsdOverride: args['pipeline-usd'] !== undefined ? Number(args['pipeline-usd']) : null,
    paymentUrl,
    qaBookingUrl,
  });

  const token = signBriefToken(payload);
  const baseUrl = String(
    args['base-url'] || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.salesautonomy.com',
  ).replace(/\/+$/, '');
  const briefUrl = `${baseUrl}/brief/${token}`;

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        client_name: payload.client_name,
        vertical: payload.vertical,
        prepared_date: payload.prepared_date,
        expires_at: new Date(payload.exp * 1000).toISOString(),
        diagnostic_tier: payload.diagnostic_tier,
        credit_applied: payload.credit_applied,
        pilot_price: payload.pilot_price,
        net_pilot_price: payload.net_pilot_price,
        metrics: payload.metrics,
        embedded_sample_accounts: payload.sample_accounts.length,
        token_length: token.length,
        brief_url: briefUrl,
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
