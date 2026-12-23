#!/usr/bin/env node
/**
 * Sales Autonomy Agency OS — Moat 1: Pre-Launch Mobile & Split-Pixel QA Script
 *
 * Audits any live or staging funnel URL in a 390x844 mobile viewport before ads launch:
 *   1. Mobile layout integrity: flags horizontal overflow at 360px and 390px.
 *   2. Copy & proof hygiene: flags placeholder strings, banned B2B fluff words,
 *      and unverified testimonials not present in the client's approved proof file.
 *   3. Split-pixel verification: intercepts Meta Pixel (`facebook.com/tr`) and
 *      server CAPI (`/api/meta/events`) calls to verify:
 *        - ZERO `Lead` / `Schedule` conversion fires on initial landing page or unqualified path.
 *        - `Lead` / `Schedule` fires ONLY on the verified Qualified Thank-You / Booking view.
 *
 * Usage:
 *   node agency-os/scripts/qa_mobile_pixel_check.mjs \
 *     --url https://www.salesautonomy.com/start \
 *     [--unqualified-url https://www.salesautonomy.com/start/resources] \
 *     [--qualified-url https://www.salesautonomy.com/start/book?token=...] \
 *     [--approved-proof ./clients/b2b-advisors/approved_proof.json]
 */

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const PLACEHOLDER_PATTERNS = [
  /\blorem ipsum\b/i,
  /\[(?:client|company|insert|placeholder|your name|testimonial)[^\]]*\]/i,
  /\b(?:jane doe|john doe|acme corp|sample testimonial)\b/i,
  /\bTBD\b/,
];

const BANNED_FLUFF_WORDS = [
  'leverage',
  'utilize',
  'synergy',
  'empower',
  'robust',
  'ecosystem',
  'game-changer',
  'best-in-class',
  'cutting-edge',
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (!tok.startsWith('--')) continue;
    const eq = tok.indexOf('=');
    if (eq !== -1) {
      args[tok.slice(2, eq)] = tok.slice(eq + 1);
    } else {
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

export function auditPageTextHygiene(pageText, approvedProofQuotes = []) {
  const text = String(pageText || '');
  const placeholderHits = [];
  for (const re of PLACEHOLDER_PATTERNS) {
    const m = text.match(re);
    if (m) placeholderHits.push(m[0]);
  }

  const fluffHits = [];
  for (const word of BANNED_FLUFF_WORDS) {
    const re = new RegExp(`\\b${word.replace('-', '[-\\s]')}\\b`, 'i');
    if (re.test(text)) fluffHits.push(word);
  }

  // Detect quoted testimonials (strings inside curly/straight quotes > 45 chars)
  const quoteMatches = Array.from(text.matchAll(/[“"]([^”"]{45,260})[”"]/g)).map((m) =>
    m[1].trim(),
  );
  const approvedLower = approvedProofQuotes.map((q) => String(q).toLowerCase().trim());
  const unverifiedQuotes =
    approvedLower.length > 0
      ? quoteMatches.filter(
          (q) => !approvedLower.some((a) => a.includes(q.toLowerCase().slice(0, 35))),
        )
      : [];

  return {
    passed: placeholderHits.length === 0 && fluffHits.length === 0 && unverifiedQuotes.length === 0,
    placeholderHits,
    fluffHits,
    unverifiedQuotes,
  };
}

export function classifyMetaPixelEvent(urlString, postData = '') {
  const events = [];
  try {
    const u = new URL(urlString);
    if (u.hostname.includes('facebook.com') && u.pathname.includes('/tr')) {
      const ev = u.searchParams.get('ev');
      if (ev) events.push({ transport: 'pixel', eventName: ev });
    }
    if (u.pathname.includes('/api/meta/events') && postData) {
      const parsed = JSON.parse(postData);
      if (parsed?.eventName) {
        events.push({ transport: 'capi', eventName: String(parsed.eventName) });
      }
    }
  } catch {
    // ignore unparseable requests
  }
  return events;
}

export function evaluateSplitPixelRules({
  landingEvents = [],
  unqualifiedEvents = [],
  qualifiedEvents = [],
  requireQualifiedConversion = false,
}) {
  const isConv = (e) => /^(Lead|Schedule|CompleteRegistration|Purchase)$/i.test(e.eventName);
  const landingConv = landingEvents.filter(isConv);
  const unqualifiedConv = unqualifiedEvents.filter(isConv);
  const qualifiedConv = qualifiedEvents.filter(isConv);

  const failures = [];
  if (landingConv.length > 0) {
    failures.push(
      `Landing page prematurely fired conversion event(s): ${landingConv.map((e) => e.eventName).join(', ')}`,
    );
  }
  if (unqualifiedConv.length > 0) {
    failures.push(
      `Unqualified/salvage route polluted Meta pixel with: ${unqualifiedConv.map((e) => e.eventName).join(', ')}`,
    );
  }
  if (requireQualifiedConversion && qualifiedConv.length === 0) {
    failures.push('Qualified thank-you/booking route fired ZERO conversion events (Lead/Schedule).');
  }

  return {
    passed: failures.length === 0,
    landingConv,
    unqualifiedConv,
    qualifiedConv,
    failures,
  };
}

async function inspectUrlWithPlaywright(url, viewport = { width: 390, height: 844 }) {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    throw new Error(
      'Playwright npm package not installed locally. Run with Node + Playwright or install playwright in dev environment.',
    );
  }

  const browser = await playwright.chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const capturedMetaEvents = [];

  page.on('request', (req) => {
    const matched = classifyMetaPixelEvent(req.url(), req.postData() || '');
    capturedMetaEvents.push(...matched);
  });

  await page.goto(url, { waitUntil: 'networkidle', timeout: 25_000 });
  await page.waitForTimeout(1200);

  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const overflowPx = Math.max(doc.scrollWidth, body.scrollWidth) - window.innerWidth;
    const text = (body?.innerText || '').replace(/\s+/g, ' ').trim();
    return {
      title: document.title,
      innerWidth: window.innerWidth,
      scrollWidth: Math.max(doc.scrollWidth, body.scrollWidth),
      overflowPx,
      textSample: text.slice(0, 12_000),
    };
  });

  await browser.close();
  return { url, metrics, capturedMetaEvents };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.url) {
    console.error(
      'Usage: node agency-os/scripts/qa_mobile_pixel_check.mjs --url <landing-url> [--unqualified-url <url>] [--qualified-url <url>] [--approved-proof <json>]',
    );
    process.exit(1);
  }

  let approvedProof = [];
  if (args['approved-proof'] && fs.existsSync(args['approved-proof'])) {
    const raw = JSON.parse(fs.readFileSync(args['approved-proof'], 'utf8'));
    approvedProof = Array.isArray(raw) ? raw : Array.isArray(raw.quotes) ? raw.quotes : [];
  }

  const landing = await inspectUrlWithPlaywright(String(args.url), { width: 390, height: 844 });
  const narrow = await inspectUrlWithPlaywright(String(args.url), { width: 360, height: 800 });

  const unqualified = args['unqualified-url']
    ? await inspectUrlWithPlaywright(String(args['unqualified-url']), { width: 390, height: 844 })
    : null;
  const qualified = args['qualified-url']
    ? await inspectUrlWithPlaywright(String(args['qualified-url']), { width: 390, height: 844 })
    : null;

  const textAudit = auditPageTextHygiene(landing.metrics.textSample, approvedProof);
  const pixelAudit = evaluateSplitPixelRules({
    landingEvents: landing.capturedMetaEvents,
    unqualifiedEvents: unqualified ? unqualified.capturedMetaEvents : [],
    qualifiedEvents: qualified ? qualified.capturedMetaEvents : [],
    requireQualifiedConversion: Boolean(qualified),
  });

  const overflowFailed = landing.metrics.overflowPx > 2 || narrow.metrics.overflowPx > 2;
  const overallPassed = textAudit.passed && pixelAudit.passed && !overflowFailed;

  const report = {
    status: overallPassed ? 'PASS' : 'FAIL',
    checked_at: new Date().toISOString(),
    mobile_layout: {
      width_390_overflow_px: landing.metrics.overflowPx,
      width_360_overflow_px: narrow.metrics.overflowPx,
      passed: !overflowFailed,
    },
    copy_and_proof_hygiene: textAudit,
    split_pixel_audit: pixelAudit,
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(overallPassed ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
