/**
 * Sales Autonomy — Live Web Reader (HTTP + Playwright Fallback) & OpenRouter Structured Extractor
 *
 * Reads company websites reliably (falling back to headless Playwright Chromium for JS/React
 * or Cloudflare-protected pages) and uses OpenRouter (`google/gemini-3.8-flash`) to verify
 * up to 5 custom account columns with strict zero-hallucination and zero-PII enforcement.
 */

import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  DEFAULT_RESEARCH_MODEL,
  extractJsonObject,
  httpText,
  openRouterChat,
} from './http_client.mjs';

const execFileAsync = promisify(execFile);
const PLAYWRIGHT_HELPER = path.resolve(process.cwd(), 'pipelines/lib/playwright_fetch.py');

const BLOCKED_PII_PATTERN = /(email|phone|mobile|cell|ssn|first_name|last_name|person_name)/i;

export function stripHtmlToText(html) {
  if (!html) return '';
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchViaPlaywright(url) {
  try {
    const { stdout } = await execFileAsync('python3', [PLAYWRIGHT_HELPER, url], {
      timeout: 22000,
      maxBuffer: 8 * 1024 * 1024,
    });
    return JSON.parse(stdout);
  } catch (err) {
    return { ok: false, status: 0, final_url: url, text: '', discovered_links: {}, error: err.message };
  }
}

export async function readCompanyPages({ finalUrl, initialHtml = '', needsPlaywright = false, locationsUrl = null }) {
  let mainText = stripHtmlToText(initialHtml);
  let usedPlaywright = false;
  let discoveredLinks = {};

  // Trigger Playwright headless browser if direct HTML was blocked or looks like a thin JS shell
  if (finalUrl && (needsPlaywright || mainText.length < 350)) {
    const pw = await fetchViaPlaywright(finalUrl);
    if (pw.ok && pw.text && pw.text.length > mainText.length) {
      mainText = pw.text;
      usedPlaywright = true;
      discoveredLinks = pw.discovered_links || {};
    }
  }

  // Optionally read locations/about page for richer site-count & ownership verification
  let extraText = '';
  const secondUrl = locationsUrl || discoveredLinks.locations_url || discoveredLinks.team_page_url;
  if (secondUrl && secondUrl !== finalUrl) {
    try {
      const subRes = await httpText(secondUrl, { timeoutSec: 10 });
      if (subRes.ok) {
        extraText = stripHtmlToText(subRes.text).slice(0, 2500);
      }
    } catch {
      // non-fatal
    }
  }

  const combinedText = [mainText.slice(0, 4500), extraText].filter(Boolean).join('\n\n---\n\n');
  return {
    text: combinedText.slice(0, 6500),
    usedPlaywright,
    discoveredLinks,
  };
}

export async function verifyAccountWithOpenRouter({
  companyName,
  domain,
  city,
  state,
  locationCount,
  vertical,
  fitRules,
  requestedColumns = [],
  pageText,
  sourceUrl,
}) {
  if (!pageText || pageText.length < 120) {
    return null;
  }

  const columnsPrompt =
    requestedColumns.length > 0
      ? `Extract ONLY these custom fields (keep values short, factual, or "not_verified"): ${requestedColumns.join(', ')}`
      : 'Extract up to 4 concise factual corporate fields relevant to the fit rules (e.g., ownership_type, specialty_focus, service_footprint, commercial_focus).';

  const prompt = [
    'You are a strict B2B corporate data verifier. You ONLY report facts explicitly observed in the provided public website text.',
    'HARD RULES:',
    '1. NEVER output personal emails, direct phone numbers, or individual personal names.',
    '2. NEVER guess or fabricate numbers, ownership, or software. If the text does not clearly confirm a fact, write "not_verified".',
    '3. Keep raw_fact strictly factual (1 sentence). Keep fit_rule_passed strictly about how the company matches the buyer criteria (1 sentence).',
    '',
    `Company: ${companyName}`,
    `Domain: ${domain || 'none'}`,
    `HQ / Seed Location: ${[city, state].filter(Boolean).join(', ')} (Seed locations: ${locationCount})`,
    `Vertical: ${vertical}`,
    `Buyer Fit Rules: ${fitRules}`,
    columnsPrompt,
    '',
    'Return ONLY valid JSON matching this exact structure:',
    '{',
    '  "domain_matches_company": true | false,',
    '  "raw_fact": "1 factual sentence directly observed on the website",',
    '  "fit_rule_passed": "1 concise sentence explaining fit against buyer rules",',
    '  "confidence_status": "verified" | "partial" | "not_verified",',
    '  "ownership_type": "independent" | "pe_or_chain" | "public_entity" | "not_verified",',
    '  "custom_fit_fields": { "key": "short value" }',
    '}',
    'Set "domain_matches_company" to false ONLY if the webpage clearly belongs to an unrelated business in a different industry or is a blank/parked/default WordPress placeholder page. Legal LLC -> parent brand DBA websites (e.g. "American Current Care PA" -> Concentra) ARE valid matches (true).',
    '',
    `Website Text (${sourceUrl || domain}):`,
    pageText.slice(0, 5000),
  ].join('\n');

  const { content } = await openRouterChat({
    model: DEFAULT_RESEARCH_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0,
    maxTokens: 1600,
    jsonMode: true,
    reasoning: { effort: 'low' },
  });

  const parsed = extractJsonObject(content);
  if (!parsed || typeof parsed !== 'object') return null;

  // Strip any accidental PII keys defensively
  const cleanFields = {};
  if (parsed.custom_fit_fields && typeof parsed.custom_fit_fields === 'object') {
    for (const [k, v] of Object.entries(parsed.custom_fit_fields)) {
      if (BLOCKED_PII_PATTERN.test(k)) continue;
      if (typeof v === 'string' && /@/.test(v)) continue;
      cleanFields[k] = v;
    }
  }
  if (parsed.ownership_type && !cleanFields.ownership_type) {
    cleanFields.ownership_type = String(parsed.ownership_type);
  }

  return {
    domain_matches_company: parsed.domain_matches_company !== false,
    raw_fact: typeof parsed.raw_fact === 'string' ? parsed.raw_fact.trim() : '',
    fit_rule_passed: typeof parsed.fit_rule_passed === 'string' ? parsed.fit_rule_passed.trim() : '',
    confidence_status: ['verified', 'partial', 'not_verified'].includes(parsed.confidence_status)
      ? parsed.confidence_status
      : 'partial',
    custom_fit_fields: cleanFields,
  };
}
