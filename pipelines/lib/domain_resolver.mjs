/**
 * Sales Autonomy — Verified Corporate Domain & Key-Page Resolver
 *
 * 3-Tier Deterministic Waterfall:
 *   1. Seed domain live HTTP verification (free)
 *   2. DataForSEO Google Maps Live Advanced (`$0.002/query`) with brand-token match guard
 *   3. OpenRouter live search (`perplexity/sonar`) fallback for non-local/holding entities
 *
 * Hard Guardrails:
 *   - Strict directory/aggregator blocklist (never returns Yelp, NPIDB, Facebook, etc.)
 *   - Verifies EVERY resolved domain with a real live HTTP check before marking verified
 */

import {
  DEFAULT_SEARCH_MODEL,
  dataForSeoPost,
  extractJsonObject,
  httpText,
  openRouterChat,
} from './http_client.mjs';

export const BLOCKED_DIRECTORY_DOMAINS = new Set([
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'tiktok.com',
  'yelp.com',
  'google.com',
  'maps.google.com',
  'business.site',
  'yellowpages.com',
  'bbb.org',
  'mapquest.com',
  'healthgrades.com',
  'zocdoc.com',
  'webmd.com',
  'vitals.com',
  'psychologytoday.com',
  'npidb.org',
  'npiprofile.com',
  'npino.com',
  'hipaaspace.com',
  'opencorporates.com',
  'dnb.com',
  'zoominfo.com',
  'bloomberg.com',
  'crunchbase.com',
  'indeed.com',
  'glassdoor.com',
  'manta.com',
  'bizapedia.com',
  'safer.fmcsa.dot.gov',
  'cms.gov',
  'hhs.gov',
  'usaspending.gov',
  'sam.gov',
  'wikipedia.org',
  'wixsite.com',
  'squarespace.com',
]);

const GENERIC_TOKENS = new Set([
  'llc',
  'inc',
  'corp',
  'corporation',
  'company',
  'co',
  'ltd',
  'pllc',
  'pc',
  'pa',
  'lp',
  'llp',
  'the',
  'and',
  'of',
  'for',
  'in',
  'at',
  'group',
  'holdings',
  'services',
  'service',
  'center',
  'centers',
  'clinic',
  'clinics',
  'health',
  'healthcare',
  'care',
  'medical',
  'medicine',
  'therapy',
  'therapeutic',
  'behavioral',
  'behavior',
  'autism',
  'aba',
  'physical',
  'dental',
  'dentist',
  'urgent',
  'home',
  'homecare',
  'rehab',
  'rehabilitation',
  'pediatric',
  'orthopedic',
  'surgical',
  'physicians',
  'affiliated',
  'network',
  'office',
  'offices',
  'system',
  'systems',
  'solutions',
  'associates',
  'partners',
  'management',
  'enterprises',
  'american',
  'national',
  'united',
  'current',
  'doctors',
  'usa',
  'us',
]);

export function cleanRootDomain(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw.trim().toLowerCase();
  if (!s || s === 'null' || s === 'none' || s === 'unknown') return null;
  if (!s.includes('://')) s = `https://${s}`;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./, '').trim();
    if (!host || !host.includes('.') || host.includes(' ')) return null;
    for (const blocked of BLOCKED_DIRECTORY_DOMAINS) {
      if (host === blocked || host.endsWith(`.${blocked}`)) return null;
    }
    return host;
  } catch {
    return null;
  }
}

function significantTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !GENERIC_TOKENS.has(w));
}

function brandMatchesCandidate(companyName, candidateTitle, candidateDomain) {
  const companyToks = significantTokens(companyName);
  // If the legal name has NO distinctive brand words (e.g. "Ab Centers PC", "Autism Therapeutic Services"),
  // never blindly guess from Maps — fall through to OpenRouter Sonar DBA lookup!
  if (companyToks.length === 0) return false;
  const titleNorm = String(candidateTitle || '').toLowerCase();
  const domBase = String(candidateDomain || '')
    .toLowerCase()
    .replace(/\.[a-z]+$/, '');
  const hits = companyToks.filter((t) => {
    const wordRe = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    // Whole-word match in title, OR full token match in domain (for tokens >= 4 chars)
    return wordRe.test(titleNorm) || (t.length >= 4 && domBase.includes(t));
  });
  // Require at least 1 strong distinctive brand token match and >= 45% overlap
  return hits.length >= 1 && hits.length / companyToks.length >= 0.45;
}

export async function verifyLiveDomain(domain) {
  const clean = cleanRootDomain(domain);
  if (!clean) return { live: false, domain: null, finalUrl: null, status: 0, html: '' };

  for (const proto of ['https', 'http']) {
    try {
      const res = await httpText(`${proto}://${clean}`, { timeoutSec: 12 });
      if (res.status >= 200 && res.status < 400) {
        const finalDomain = cleanRootDomain(res.finalUrl) || clean;
        return {
          live: true,
          domain: finalDomain,
          finalUrl: res.finalUrl,
          status: res.status,
          html: res.text,
        };
      }
      // 403/405 often means live site behind Cloudflare/WAF (Playwright can still read it)
      if (res.status === 403 || res.status === 405) {
        return {
          live: true,
          domain: clean,
          finalUrl: `${proto}://${clean}`,
          status: res.status,
          html: '',
          needsPlaywright: true,
        };
      }
    } catch {
      // try next protocol
    }
  }
  return { live: false, domain: clean, finalUrl: null, status: 0, html: '' };
}

export function extractInterestingLinksFromHtml(baseUrl, html) {
  const out = {};
  if (!html || !baseUrl) return out;
  const baseHost = cleanRootDomain(baseUrl);
  const hrefRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = hrefRe.exec(html)) !== null) {
    const href = match[1].trim();
    const label = match[2].replace(/<[^>]+>/g, ' ').trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    let abs;
    try {
      abs = new URL(href, baseUrl).toString();
    } catch {
      continue;
    }
    if (cleanRootDomain(abs) !== baseHost) continue;
    const pathname = new URL(abs).pathname.toLowerCase();
    if (/\/(blog|resource|resources|news|article)\//.test(pathname)) continue;
    const labelLower = label.toLowerCase();

    if (
      !out.team_page_url &&
      (/(leadership|our-team|\/team|about-us|\/about|who-we-are|\/company)(\/|$)/.test(pathname) ||
        /(leadership|our team|about us|meet the team)/.test(labelLower))
    ) {
      out.team_page_url = abs;
    }
    if (
      !out.locations_url &&
      (/(locations?|clinics?|offices?|centers?|service-areas?)(\/|$)/.test(pathname) ||
        /(locations|our clinics|find a location|offices)/.test(labelLower))
    ) {
      out.locations_url = abs;
    }
    if (
      !out.careers_url &&
      (/(careers?|jobs?|employment|join-our-team)(\/|$)/.test(pathname) ||
        /(careers|jobs|join our team|employment)/.test(labelLower))
    ) {
      out.careers_url = abs;
    }
  }
  return out;
}

async function searchDomainViaDataForSeoMaps(companyName, city, state) {
  const query = [companyName, city, state].filter(Boolean).join(' ').trim();
  if (!query) return null;
  try {
    const res = await dataForSeoPost('serp/google/maps/live/advanced', [
      {
        keyword: query,
        location_code: 2840,
        language_code: 'en',
        depth: 5,
      },
    ]);
    if (!res.configured || !res.ok || !res.items.length) return null;

    for (const item of res.items) {
      const candidate = cleanRootDomain(item.domain || item.url);
      if (!candidate) continue;
      if (!brandMatchesCandidate(companyName, item.title, candidate)) continue;
      return {
        domain: candidate,
        mapsTitle: item.title || null,
        mapsCategory: item.category || null,
        mapsRating: item.rating?.value || null,
        mapsReviews: item.rating?.votes_count || null,
        isClaimed: typeof item.is_claimed === 'boolean' ? item.is_claimed : null,
        source: 'dataforseo_maps',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function searchDomainViaOpenRouter(companyName, city, state, { specialty = '', locationCount = 0 } = {}) {
  const prompt = [
    'Find the official corporate parent website domain (handling legal LLC -> consumer DBA brand name mappings) for this U.S. business:',
    `Legal Organization Name: ${companyName}`,
    `Location: ${[city, state].filter(Boolean).join(', ') || 'United States'}`,
    specialty ? `Industry / Specialty: ${specialty}` : null,
    locationCount > 1 ? `Registered Locations: ${locationCount} sites` : null,
    'Rules:',
    '- If this legal entity is a known subsidiary or legal name for a parent brand (for example, "American Current Care PA" -> concentra.com, "Ab Centers PC" -> actionbehavior.com, "Duke University Affiliated Physicians" -> dukehealth.org), return the official parent website domain.',
    '- NEVER return directory sites (Yelp, Facebook, LinkedIn, Healthgrades, NPIDB, YellowPages, Bizapedia, ZoomInfo, BBB, NPIProfile).',
    '- If you are not confident it is the real official website for this exact organization, return null.',
    'Return ONLY valid JSON: {"domain": "example.com" | null, "dba_brand": "Brand Name or null", "reason": "short factual explanation"}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const { content } = await openRouterChat({
      model: DEFAULT_SEARCH_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
      maxTokens: 250,
    });
    const parsed = extractJsonObject(content);
    const candidate = cleanRootDomain(parsed?.domain);
    if (!candidate) return null;
    return {
      domain: candidate,
      dbaBrand: parsed?.dba_brand || null,
      reason: parsed?.reason || '',
      source: 'openrouter_search',
    };
  } catch {
    return null;
  }
}

export async function resolveCompanyDomain({
  companyName,
  city = '',
  state = '',
  existingDomain = null,
  specialty = '',
  locationCount = 0,
}) {
  // 1. If seed already provided a domain, verify it live first
  const preClean = cleanRootDomain(existingDomain);
  if (preClean) {
    const verified = await verifyLiveDomain(preClean);
    if (verified.live) {
      const links = extractInterestingLinksFromHtml(verified.finalUrl, verified.html);
      return {
        domain: verified.domain,
        live: true,
        status: verified.status,
        finalUrl: verified.finalUrl,
        html: verified.html,
        needsPlaywright: Boolean(verified.needsPlaywright),
        teamPageUrl: links.team_page_url || `https://${verified.domain}`,
        locationsUrl: links.locations_url || null,
        careersUrl: links.careers_url || null,
        mapsMeta: null,
        resolutionSource: 'seed_verified',
      };
    }
  }

  // 2. Primary deterministic lookup: DataForSEO Google Maps Live Advanced ($0.002/query)
  const mapsHit = await searchDomainViaDataForSeoMaps(companyName, city, state);
  if (mapsHit?.domain) {
    const verified = await verifyLiveDomain(mapsHit.domain);
    if (verified.live) {
      const links = extractInterestingLinksFromHtml(verified.finalUrl, verified.html);
      return {
        domain: verified.domain,
        live: true,
        status: verified.status,
        finalUrl: verified.finalUrl,
        html: verified.html,
        needsPlaywright: Boolean(verified.needsPlaywright),
        teamPageUrl: links.team_page_url || `https://${verified.domain}`,
        locationsUrl: links.locations_url || null,
        careersUrl: links.careers_url || null,
        mapsMeta: {
          maps_category: mapsHit.mapsCategory,
          maps_rating: mapsHit.mapsRating,
          maps_reviews: mapsHit.mapsReviews,
        },
        resolutionSource: 'dataforseo_maps_verified',
      };
    }
  }

  // 3. Fallback search: OpenRouter perplexity/sonar (handles legal LLC -> DBA parent resolution) + live HTTP check
  const sonarHit = await searchDomainViaOpenRouter(companyName, city, state, { specialty, locationCount });
  if (sonarHit?.domain) {
    const verified = await verifyLiveDomain(sonarHit.domain);
    if (verified.live) {
      const links = extractInterestingLinksFromHtml(verified.finalUrl, verified.html);
      return {
        domain: verified.domain,
        live: true,
        status: verified.status,
        finalUrl: verified.finalUrl,
        html: verified.html,
        needsPlaywright: Boolean(verified.needsPlaywright),
        teamPageUrl: links.team_page_url || `https://${verified.domain}`,
        locationsUrl: links.locations_url || null,
        careersUrl: links.careers_url || null,
        mapsMeta: sonarHit.dbaBrand ? { resolved_brand_name: sonarHit.dbaBrand } : null,
        resolutionSource: 'openrouter_search_verified',
      };
    }
  }

  return {
    domain: null,
    live: false,
    status: 0,
    finalUrl: null,
    html: '',
    needsPlaywright: false,
    teamPageUrl: null,
    locationsUrl: null,
    careersUrl: null,
    mapsMeta: null,
    resolutionSource: 'not_found',
  };
}
