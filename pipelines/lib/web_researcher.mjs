/**
 * Sales Autonomy — Live Web Reader (Pooled Playwright + Raw HTML Signature Scanner)
 * & OpenRouter Structured Extractor with Per-Column Proof & 30-Day Incremental Cache
 *
 * Key upgrades (P0 + P2):
 *   1. Deterministic raw HTML <script>/<link>/<a href>/<iframe> signature scans run
 *      BEFORE stripHtmlToText (detects ATS, EHR/patient portals, POS/field-service tools).
 *   2. Persistent pooled Playwright Chromium worker (`playwright_pool.mjs`) replaces
 *      per-URL cold Python/Chromium spawns.
 *   3. Multi-page reading (homepage + locations + leadership/about + careers + services)
 *      with per-page URL markers so every custom column carries `{ value, proof_url, evidence_quote }`.
 *   4. Structured `fit_passed`, `record_status`, `exclusion_reason`, and normalized `snake_case` keys.
 *   5. 30-day incremental cache (`research_cache.mjs`) keyed by `(root_domain, columns_hash, content_sha256)`.
 */

import {
  getDefaultResearchModel,
  extractJsonObject,
  httpText,
  openRouterChat,
} from './http_client.mjs';
import { fetchWithPooledPlaywright, closePlaywrightPool } from './playwright_pool.mjs';
import {
  computeColumnsHash,
  computeContentHash,
  getCachedResearch,
  setCachedResearch,
} from './research_cache.mjs';
import { extractInterestingLinksFromHtml } from './domain_resolver.mjs';

export { closePlaywrightPool };

const BLOCKED_PII_PATTERN = /(email|phone|mobile|cell|ssn|first_name|last_name|person_name|officer_name|owner_name)/i;

export const TECH_SIGNATURE_CATALOG = {
  ats: [
    ['Frontline/AppliTrack', [/applitrack\.com/i, /frontlineeducation\.com/i, /Powered\s+by\s+Frontline/i]],
    ['TalentEd/PowerSchool', [/tedk12\.com/i, /powerschool\.com\/talent/i, /TalentEd.*Recruit/i]],
    ['Teamtailor', [/teamtailor\.com/i]],
    ['NEOGOV', [/governmentjobs\.com/i, /neogov\.com/i]],
    ['Workday', [/myworkdayjobs\.com/i, /wd\d+\.myworkday/i]],
    ['Greenhouse', [/greenhouse\.io/i, /boards\.greenhouse/i]],
    ['Lever', [/jobs\.lever\.co/i]],
    ['Ashby', [/jobs\.ashbyhq\.com/i]],
    ['SchoolSpring', [/schoolspring\.com/i]],
    ['RedRover', [/redrover\.com/i, /ats\.redrover/i]],
    ['OLAS', [/olas\.org/i]],
    ['RecruitFront', [/recruitfront\.com/i]],
    ['iCIMS', [/icims\.com/i]],
    ['Paycom', [/paycomonline\.net/i]],
    ['ADP Workforce Now', [/workforcenow\.adp\.com/i]],
    ['BambooHR', [/bamboohr\.com/i]],
    ['SmartRecruiters', [/smartrecruiters\.com/i]],
    ['K12JobSpot', [/k12jobspot\.com/i]],
    ['JazzHR', [/applytojob\.com/i]],
    ['EdJoin', [/edjoin\.org/i]],
    ['Hireology', [/hireology\.com/i]],
    ['ApplicantPro', [/applicantpro\.com/i]],
    ['Jobvite', [/jobvite\.com/i]],
    ['UKG', [/ultipro\.com/i, /ukg\.net/i]],
    ['Paylocity', [/recruiting\.paylocity/i, /paylocity\.com/i]],
    ['Oracle/Taleo', [/taleo\.net/i]],
    ['TalentReef', [/talentreef\.com/i]],
    ['Breezy HR', [/breezy\.hr/i]],
    ['Workable', [/apply\.workable\.com/i]],
    ['Dayforce', [/dayforcehcm\.com/i]],
  ],
  ehr_portal: [
    ['Epic MyChart', [/mychart\./i, /mychart\/Authentication/i, /epic\.com\/mychart/i]],
    ['Athenahealth', [/athenahealth\.com/i, /athena\.io/i, /athenanet/i]],
    ['ModMed (EMA)', [/modmed\.com/i, /\.ema\.md/i]],
    ['eClinicalWorks / Healow', [/healow\.com/i, /eclinicalworks\.com/i]],
    ['NextGen', [/nextgen\.com/i, /nextmd\.com/i]],
    ['SimplePractice', [/simplepractice\.com/i, /clientportal\.me/i]],
    ['Tebra / Kareo', [/kareo\.com/i, /tebra\.com/i]],
    ['DrChrono', [/drchrono\.com/i]],
    ['Practice Fusion', [/patientfusion\.com/i]],
    ['Dentrix', [/dentrix\.com/i, /dentrixascend/i]],
    ['Open Dental', [/opendental\.com/i, /patientviewer\.com/i]],
    ['Curve Hero', [/curvehero\.com/i]],
    ['Phreesia', [/phreesia\.com/i, /phreesia\.net/i]],
    ['Klara', [/klara\.com/i]],
    ['Jane App', [/janeapp\.com/i]],
    ['WebPT', [/webpt\.com/i]],
    ['Prompt EMR', [/promptemr\.com/i]],
    ['CentralReach', [/centralreach\.com/i]],
    ['RethinkBH', [/rethinkbehavioralhealth\.com/i]],
    ['TherapyNotes', [/therapynotes\.com/i]],
    ['Valant', [/valant\.io/i]],
    ['FollowMyHealth', [/followmyhealth\.com/i]],
    ['AlohaABA', [/alohaaba\.com/i]],
  ],
  field_or_pos: [
    ['ServiceTitan', [/servicetitan\.com/i, /st-widget/i]],
    ['Housecall Pro', [/housecallpro\.com/i]],
    ['Jobber', [/getjobber\.com/i, /clienthub\.getjobber/i]],
    ['Toast POS', [/toasttab\.com/i]],
    ['Olo', [/olo\.com/i]],
    ['Square', [/squareup\.com/i, /square\.site/i]],
    ['Clover', [/clover\.com/i]],
    ['Mindbody', [/mindbodyonline\.com/i]],
    ['Podium', [/podium\.com/i]],
  ],
};

export function toSnakeKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function stripHtmlToText(html) {
  if (!html) return '';
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic raw HTML / asset URL signature scanner — runs BEFORE stripHtmlToText
 * so embedded <script>, <iframe>, <link>, and <a href> portals/ATS/EHR/POS are never lost.
 */
export function detectTechSignaturesFromHtml(html = '', urls = []) {
  const haystackParts = [String(html || ''), ...(Array.isArray(urls) ? urls.map(String) : [])];
  const haystack = haystackParts.join('\n');
  const found = {
    ats: [],
    ehr_portal: [],
    field_or_pos: [],
    proof_urls: {},
  };
  if (!haystack.trim()) return found;

  const urlPool = (Array.isArray(urls) ? urls : []).filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
  // Extract inline URLs from raw HTML attributes too
  const attrRe = /(?:href|src|action)=["'](https?:\/\/[^"']+)["']/gi;
  let m;
  while ((m = attrRe.exec(String(html || ''))) !== null && urlPool.length < 250) {
    urlPool.push(m[1]);
  }

  for (const [category, specs] of Object.entries(TECH_SIGNATURE_CATALOG)) {
    for (const [label, patterns] of specs) {
      if (patterns.some((re) => re.test(haystack))) {
        found[category].push(label);
        const matchedUrl = urlPool.find((u) => patterns.some((re) => re.test(u)));
        if (matchedUrl) {
          found.proof_urls[label] = matchedUrl;
        }
      }
    }
  }

  return found;
}

/**
 * Estimates open-role count deterministically from a careers / ATS page when explicit
 * counts or repeated job-listing markers appear in the fetched page text/HTML.
 */
export function estimateOpenRolesFromPage(text = '', html = '') {
  const hay = `${text || ''}`;
  // Explicit counters like "24 open positions", "Showing 1-15 of 42 jobs", "12 job openings"
  const explicitPatterns = [
    /\bshowing\s+\d+\s*(?:-|to)\s*\d+\s+of\s+(\d{1,4})\s+(?:jobs?|positions?|openings?|results?|roles?)\b/i,
    /\b(\d{1,4})\s+(?:open\s+)?(?:positions?|job\s+openings?|open\s+roles?|vacancies|jobs?\s+available|current\s+openings?)\b/i,
    /\b(?:open\s+positions?|current\s+openings?|available\s+jobs?)\s*[:(]\s*(\d{1,4})\b/i,
  ];
  for (const re of explicitPatterns) {
    const match = hay.match(re);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > 0 && n <= 5000) {
        return { count: n, method: 'explicit_counter' };
      }
    }
  }

  // Fallback: count repeated "Apply Now" / job-card anchors in careers HTML (conservative)
  if (html) {
    const applyMatches = html.match(/<a\b[^>]*>(?:\s|&nbsp;)*(?:apply\s+now|view\s+job|apply\s+for\s+this\s+job)(?:\s|&nbsp;)*<\/a>/gi);
    if (applyMatches && applyMatches.length >= 2) {
      return { count: applyMatches.length, method: 'apply_button_count' };
    }
  }

  return { count: null, method: null };
}

export async function fetchViaPlaywright(url, timeoutMs = 15000) {
  try {
    return await fetchWithPooledPlaywright(url, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      status: 0,
      final_url: url,
      text: '',
      discovered_links: {},
      external_links: [],
      asset_urls: [],
      error: err.message,
    };
  }
}

function mergeTechSignatures(a, b) {
  return {
    ats: Array.from(new Set([...(a?.ats || []), ...(b?.ats || [])])),
    ehr_portal: Array.from(new Set([...(a?.ehr_portal || []), ...(b?.ehr_portal || [])])),
    field_or_pos: Array.from(new Set([...(a?.field_or_pos || []), ...(b?.field_or_pos || [])])),
    proof_urls: { ...(a?.proof_urls || {}), ...(b?.proof_urls || {}) },
  };
}

export async function readCompanyPages({
  finalUrl,
  initialHtml = '',
  needsPlaywright = false,
  locationsUrl = null,
  teamPageUrl = null,
  careersUrl = null,
  servicesUrl = null,
  externalLinks = [],
}) {
  let mainText = stripHtmlToText(initialHtml);
  let usedPlaywright = false;
  let discoveredLinks = {};
  let allExternalLinks = Array.isArray(externalLinks) ? [...externalLinks] : [];
  let assetUrls = [];
  const fetchedUrls = [];
  const pageSections = [];

  if (finalUrl) fetchedUrls.push(finalUrl);

  // Extract initial links & raw HTML signatures BEFORE stripping HTML
  let techSignatures = detectTechSignaturesFromHtml(
    initialHtml,
    [finalUrl, ...allExternalLinks.map((l) => l.url)].filter(Boolean),
  );
  if (initialHtml && finalUrl) {
    const htmlLinks = extractInterestingLinksFromHtml(finalUrl, initialHtml);
    discoveredLinks = { ...htmlLinks };
    if (Array.isArray(htmlLinks.external_links)) {
      allExternalLinks.push(...htmlLinks.external_links);
    }
  }

  // Trigger pooled Playwright headless browser if direct HTML was blocked or looks like a thin JS shell
  if (finalUrl && (needsPlaywright || mainText.length < 350)) {
    const pw = await fetchViaPlaywright(finalUrl);
    if (pw.ok && pw.text && pw.text.length > mainText.length) {
      mainText = pw.text;
      usedPlaywright = true;
      discoveredLinks = { ...discoveredLinks, ...(pw.discovered_links || {}) };
      if (Array.isArray(pw.external_links)) allExternalLinks.push(...pw.external_links);
      if (Array.isArray(pw.asset_urls)) assetUrls = pw.asset_urls;
      const pwTech = detectTechSignaturesFromHtml('', [
        pw.final_url,
        ...assetUrls,
        ...(pw.external_links || []).map((l) => l.url),
      ]);
      techSignatures = mergeTechSignatures(techSignatures, pwTech);
    }
  }

  if (mainText) {
    pageSections.push(`[PAGE: ${finalUrl}]\n${mainText.slice(0, 4200)}`);
  }

  // Build up to 3 high-value secondary pages (locations, leadership/about, careers, services)
  const candidateSubPages = [
    { kind: 'locations', url: locationsUrl || discoveredLinks.locations_url },
    { kind: 'team', url: teamPageUrl || discoveredLinks.team_page_url },
    { kind: 'careers', url: careersUrl || discoveredLinks.careers_url },
    { kind: 'services', url: servicesUrl || discoveredLinks.services_url },
  ].filter((c) => c.url && c.url !== finalUrl);

  const seenUrls = new Set([finalUrl]);
  const uniqueSubPages = [];
  for (const c of candidateSubPages) {
    if (seenUrls.has(c.url)) continue;
    seenUrls.add(c.url);
    uniqueSubPages.push(c);
    if (uniqueSubPages.length >= 3) break;
  }

  let openRolesEstimate = { count: null, method: null, proof_url: null };

  for (const sub of uniqueSubPages) {
    try {
      const subRes = await httpText(sub.url, { timeoutSec: 10 });
      let subUrl = subRes.finalUrl || sub.url;
      let subHtml = subRes.ok && subRes.text ? subRes.text : '';
      let subText = stripHtmlToText(subHtml);

      // Fall back to pooled Playwright for JS-rendered careers/ATS boards or WAF-blocked subpages
      if ((sub.kind === 'careers' || usedPlaywright) && subText.length < 250) {
        const pwSub = await fetchViaPlaywright(sub.url, 12000);
        if (pwSub.ok && pwSub.text && pwSub.text.length > subText.length) {
          subUrl = pwSub.final_url || subUrl;
          subText = pwSub.text;
          usedPlaywright = true;
          const pwSubTech = detectTechSignaturesFromHtml('', [
            subUrl,
            ...(pwSub.asset_urls || []),
            ...(pwSub.external_links || []).map((l) => l.url),
          ]);
          techSignatures = mergeTechSignatures(techSignatures, pwSubTech);
        }
      }

      if (subHtml) {
        const subTech = detectTechSignaturesFromHtml(subHtml, [subUrl]);
        techSignatures = mergeTechSignatures(techSignatures, subTech);
      }
      if (subText.length > 60) {
        fetchedUrls.push(subUrl);
        pageSections.push(`[PAGE (${sub.kind}): ${subUrl}]\n${subText.slice(0, 2200)}`);
      }
      if (sub.kind === 'careers' && (subText.length > 60 || subHtml)) {
        const est = estimateOpenRolesFromPage(subText, subHtml);
        if (est.count !== null) {
          openRolesEstimate = { ...est, proof_url: subUrl };
        }
      }
    } catch {
      // non-fatal sub-page failure
    }
  }

  const combinedText = pageSections.join('\n\n---\n\n');
  return {
    text: combinedText.slice(0, 10500),
    usedPlaywright,
    discoveredLinks,
    externalLinks: allExternalLinks,
    fetchedUrls: Array.from(new Set(fetchedUrls.filter(Boolean))),
    techSignatures,
    openRolesEstimate,
  };
}

function normalizeProofUrl(candidate, allowedUrls, fallbackUrl) {
  if (!candidate || typeof candidate !== 'string') return fallbackUrl || null;
  const trimmed = candidate.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return fallbackUrl || null;
  if (allowedUrls.has(trimmed)) return trimmed;
  // Allow exact hostname match to one of the fetched/external URLs
  try {
    const parsed = new URL(trimmed);
    for (const u of allowedUrls) {
      try {
        const au = new URL(u);
        if (au.hostname === parsed.hostname && (au.pathname === parsed.pathname || trimmed === u)) {
          return u;
        }
      } catch {
        // continue
      }
    }
  } catch {
    return fallbackUrl || null;
  }
  return fallbackUrl || null;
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
  fetchedUrls = [],
  techSignatures = null,
  openRolesEstimate = null,
  useCache = true,
  useSupabaseCache = true,
}) {
  if (!pageText || pageText.length < 120) {
    return null;
  }

  const columnsHash = computeColumnsHash({ vertical, fitRules, requestedColumns });
  const contentSha256 = computeContentHash(pageText, techSignatures || {});

  if (useCache && domain) {
    const hit = await getCachedResearch({
      domain,
      columnsHash,
      contentSha256,
      useSupabase: useSupabaseCache,
    });
    if (hit?.research_payload) {
      return {
        ...hit.research_payload,
        _cache_hit: true,
        _cache_source: hit.cache_source,
      };
    }
  }

  const normalizedRequested = (Array.isArray(requestedColumns) ? requestedColumns : [])
    .map((c) => ({ label: String(c).trim(), key: toSnakeKey(c) }))
    .filter((c) => c.key);

  const columnsPrompt =
    normalizedRequested.length > 0
      ? `Extract ONLY these custom fields using exact snake_case keys (${normalizedRequested.map((c) => `${c.key} = "${c.label}"`).join('; ')}). Every field MUST be an object: {"value": "short factual value or not_verified", "proof_url": "exact URL from [PAGE: ...] above", "evidence_quote": "short verbatim phrase <= 120 chars"}.`
      : 'Extract up to 4 concise factual corporate fields relevant to the fit rules using snake_case keys (e.g., ownership_type, specialty_focus, service_footprint, commercial_focus). Every field MUST be an object: {"value": "short factual value or not_verified", "proof_url": "exact URL from [PAGE: ...] above", "evidence_quote": "short verbatim phrase <= 120 chars"}.';

  const techSummaryLines = [];
  if (techSignatures?.ats?.length) {
    techSummaryLines.push(`Detected ATS signatures in raw HTML/links: ${techSignatures.ats.join(', ')}`);
  }
  if (techSignatures?.ehr_portal?.length) {
    techSummaryLines.push(`Detected EHR/Patient Portal signatures in raw HTML/links: ${techSignatures.ehr_portal.join(', ')}`);
  }
  if (techSignatures?.field_or_pos?.length) {
    techSummaryLines.push(`Detected POS/Field-Service signatures in raw HTML/links: ${techSignatures.field_or_pos.join(', ')}`);
  }
  if (openRolesEstimate?.count !== null && openRolesEstimate?.count !== undefined) {
    techSummaryLines.push(`Observed open roles on careers page: ~${openRolesEstimate.count} (${openRolesEstimate.proof_url || sourceUrl})`);
  }

  const prompt = [
    'You are a strict B2B corporate data verifier. You ONLY report facts explicitly observed in the provided public website pages and deterministic HTML signatures.',
    'HARD RULES:',
    '1. NEVER output personal emails, direct phone numbers, or individual personal names.',
    '2. NEVER guess or fabricate numbers, ownership, or software. If the text does not clearly confirm a fact, write "not_verified".',
    '3. Keep raw_fact strictly factual (1 sentence). Keep fit_rule_passed strictly about how the company matches or fails the buyer criteria (1 sentence).',
    '4. Evaluate fit_passed strictly as true or false against Buyer Fit Rules. If the company fails (e.g. it is a national hospital system, a residential-only operator, a single-location practice, a nurse registry when clinics are required, or out of scope), set fit_passed: false, record_status: "out_of_fit", and explain concisely in exclusion_reason.',
    '5. If the website explicitly states the business permanently closed, set record_status: "closed". If acquired by a larger chain/PE platform and clearly rebranded/absorbed, set record_status: "acquired" (or "out_of_fit" if PE/chains are excluded). Otherwise "active".',
    '6. Every custom_fit_fields key MUST be snake_case and map to {"value", "proof_url", "evidence_quote"} using ONLY URLs shown in [PAGE: ...].',
    '',
    `Company: ${companyName}`,
    `Domain: ${domain || 'none'}`,
    `HQ / Seed Location: ${[city, state].filter(Boolean).join(', ')} (Seed locations: ${locationCount})`,
    `Vertical: ${vertical}`,
    `Buyer Fit Rules: ${fitRules}`,
    columnsPrompt,
    ...(techSummaryLines.length > 0 ? ['', 'Deterministic HTML Tech Observations:', ...techSummaryLines] : []),
    '',
    'Return ONLY valid JSON matching this exact structure:',
    '{',
    '  "domain_matches_company": true | false,',
    '  "fit_passed": true | false,',
    '  "record_status": "active" | "closed" | "acquired" | "out_of_fit",',
    '  "exclusion_reason": "short reason if fit_passed is false, otherwise null",',
    '  "raw_fact": "1 factual sentence directly observed on the website",',
    '  "fit_rule_passed": "1 concise sentence explaining fit against buyer rules",',
    '  "confidence_status": "verified" | "partial" | "not_verified",',
    '  "ownership_type": "independent" | "pe_or_chain" | "public_entity" | "not_verified",',
    '  "custom_fit_fields": {',
    '    "snake_case_key": { "value": "short value", "proof_url": "https://...", "evidence_quote": "short quote" }',
    '  }',
    '}',
    'Set "domain_matches_company" to false ONLY if the webpage clearly belongs to an unrelated business in a different industry or is a blank/parked/default WordPress placeholder page. Legal LLC -> parent brand DBA websites (e.g. "American Current Care PA" -> Concentra) ARE valid matches (true).',
    '',
    `Website Pages (${sourceUrl || domain}):`,
    pageText.slice(0, 9500),
  ].join('\n');

  const { content } = await openRouterChat({
    model: getDefaultResearchModel(),
    messages: [{ role: 'user', content: prompt }],
    temperature: 0,
    maxTokens: 1800,
    jsonMode: true,
    reasoning: { effort: 'low' },
  });

  const parsed = extractJsonObject(content);
  if (!parsed || typeof parsed !== 'object') return null;

  const allowedUrls = new Set(
    [
      sourceUrl,
      ...(Array.isArray(fetchedUrls) ? fetchedUrls : []),
      ...Object.values(techSignatures?.proof_urls || {}),
    ].filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u)),
  );
  const fallbackProofUrl = sourceUrl || (domain ? `https://${domain}` : null);

  // Normalize all custom_fit_fields keys to snake_case and build per-column evidence
  const cleanFields = {};
  const cleanEvidence = {};

  if (parsed.custom_fit_fields && typeof parsed.custom_fit_fields === 'object') {
    for (const [rawKey, rawVal] of Object.entries(parsed.custom_fit_fields)) {
      const snake = toSnakeKey(rawKey);
      if (!snake || BLOCKED_PII_PATTERN.test(snake)) continue;

      if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
        const valStr = rawVal.value === null || rawVal.value === undefined ? 'not_verified' : String(rawVal.value).trim();
        if (/@/.test(valStr)) continue;
        const quoteStr = typeof rawVal.evidence_quote === 'string' && !/@/.test(rawVal.evidence_quote)
          ? rawVal.evidence_quote.trim().slice(0, 180)
          : '';
        const proofUrl = normalizeProofUrl(rawVal.proof_url, allowedUrls, fallbackProofUrl);
        cleanFields[snake] = valStr || 'not_verified';
        cleanEvidence[snake] = {
          value: valStr || 'not_verified',
          proof_url: valStr && valStr !== 'not_verified' ? proofUrl : null,
          evidence_quote: quoteStr || null,
        };
      } else if (rawVal !== null && rawVal !== undefined) {
        const valStr = String(rawVal).trim();
        if (/@/.test(valStr)) continue;
        cleanFields[snake] = valStr || 'not_verified';
        cleanEvidence[snake] = {
          value: valStr || 'not_verified',
          proof_url: valStr && valStr !== 'not_verified' ? fallbackProofUrl : null,
          evidence_quote: null,
        };
      }
    }
  }

  // Merge deterministic HTML tech signatures so EHR/ATS/POS detections are always grounded
  if (techSignatures?.ehr_portal?.length) {
    const ehrVal = techSignatures.ehr_portal.join(', ');
    const ehrProof = techSignatures.proof_urls[techSignatures.ehr_portal[0]] || fallbackProofUrl;
    if (!cleanFields.patient_portal_or_ehr_hint || cleanFields.patient_portal_or_ehr_hint === 'not_verified') {
      cleanFields.patient_portal_or_ehr_hint = ehrVal;
      cleanEvidence.patient_portal_or_ehr_hint = {
        value: ehrVal,
        proof_url: ehrProof,
        evidence_quote: `Detected raw HTML/link signature: ${ehrVal}`,
      };
    }
    if (!cleanFields.live_software || cleanFields.live_software === 'not_verified') {
      cleanFields.live_software = ehrVal;
      cleanEvidence.live_software = {
        value: ehrVal,
        proof_url: ehrProof,
        evidence_quote: `Detected raw HTML/link signature: ${ehrVal}`,
      };
    }
  }
  if (techSignatures?.ats?.length) {
    const atsVal = techSignatures.ats.join(', ');
    const atsProof = techSignatures.proof_urls[techSignatures.ats[0]] || fallbackProofUrl;
    if (!cleanFields.current_ats || cleanFields.current_ats === 'not_verified') {
      cleanFields.current_ats = atsVal;
      cleanEvidence.current_ats = {
        value: atsVal,
        proof_url: atsProof,
        evidence_quote: `Detected ATS signature: ${atsVal}`,
      };
    }
  }
  if (techSignatures?.field_or_pos?.length) {
    const posVal = techSignatures.field_or_pos.join(', ');
    const posProof = techSignatures.proof_urls[techSignatures.field_or_pos[0]] || fallbackProofUrl;
    if (!cleanFields.live_software || cleanFields.live_software === 'not_verified') {
      cleanFields.live_software = posVal;
      cleanEvidence.live_software = {
        value: posVal,
        proof_url: posProof,
        evidence_quote: `Detected software signature: ${posVal}`,
      };
    }
  }
  if (openRolesEstimate?.count !== null && openRolesEstimate?.count !== undefined) {
    cleanFields.open_roles_count = openRolesEstimate.count;
    cleanEvidence.open_roles_count = {
      value: openRolesEstimate.count,
      proof_url: openRolesEstimate.proof_url || fallbackProofUrl,
      evidence_quote: `Detected ${openRolesEstimate.count} open roles via ${openRolesEstimate.method}`,
    };
  }

  const validOwnership = ['independent', 'pe_or_chain', 'public_entity', 'not_verified'].includes(
    parsed.ownership_type,
  )
    ? parsed.ownership_type
    : 'not_verified';

  if (!cleanFields.ownership_type || cleanFields.ownership_type === 'not_verified') {
    cleanFields.ownership_type = validOwnership;
    cleanEvidence.ownership_type = cleanEvidence.ownership_type || {
      value: validOwnership,
      proof_url: validOwnership !== 'not_verified' ? fallbackProofUrl : null,
      evidence_quote: null,
    };
  }

  const fitPassed = parsed.fit_passed !== false;
  const rawRecordStatus = String(parsed.record_status || 'active').toLowerCase();
  let recordStatus = ['active', 'closed', 'acquired', 'out_of_fit'].includes(rawRecordStatus)
    ? rawRecordStatus
    : 'active';
  if (!fitPassed && recordStatus === 'active') {
    recordStatus = 'out_of_fit';
  }

  const exclusionReason =
    !fitPassed || recordStatus === 'out_of_fit'
      ? String(parsed.exclusion_reason || parsed.fit_rule_passed || 'Failed buyer fit criteria').trim().slice(0, 220)
      : null;

  const result = {
    domain_matches_company: parsed.domain_matches_company !== false,
    fit_passed: fitPassed,
    record_status: recordStatus,
    exclusion_reason: exclusionReason,
    raw_fact: typeof parsed.raw_fact === 'string' ? parsed.raw_fact.trim() : '',
    fit_rule_passed: typeof parsed.fit_rule_passed === 'string' ? parsed.fit_rule_passed.trim() : '',
    confidence_status: ['verified', 'partial', 'not_verified'].includes(parsed.confidence_status)
      ? parsed.confidence_status
      : 'partial',
    ownership_type: validOwnership,
    custom_fit_fields: cleanFields,
    custom_fit_evidence: cleanEvidence,
  };

  if (useCache && domain && result.domain_matches_company) {
    await setCachedResearch({
      domain,
      columnsHash,
      contentSha256,
      finalUrl: fallbackProofUrl,
      researchPayload: result,
      techSignatures: techSignatures || {},
      useSupabase: useSupabaseCache,
    });
  }

  return result;
}
