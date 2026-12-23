/**
 * Sales Autonomy — Verified Corporate Domain & Key-Page Resolver
 *
 * 3-Tier Deterministic Waterfall:
 *   1. Seed domain live HTTP verification (free)
 *   2. DataForSEO Google Maps Live Advanced (`$0.002/query`) with strict brand-token match guard
 *   3. OpenRouter live search (`perplexity/sonar`) fallback for non-local/holding entities
 *
 * Hard Guardrails:
 *   - Strict directory/aggregator blocklist (never returns Yelp, NPIDB, Facebook, etc.)
 *   - Trucking/trade/healthcare/US-state stop-words prevent generic false matches
 *   - Rejects utility/legal/news/accessibility paths when selecting `team_page_url`
 *   - Preserves hosted off-domain ATS / careers and EHR / patient portal links
 *   - Verifies EVERY resolved domain with a real live HTTP check before marking verified
 */

import {
  getDefaultSearchModel,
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
  'mapcarta.com',
  'chamberofcommerce.com',
  'dandb.com',
  'apollo.io',
  'rocketreach.co',
  'signalhire.com',
  'buzzfile.com',
  'quicktransportsolutions.com',
  'saferweb.com',
  'dotoperatingauthority.com',
]);

export const GENERIC_TOKENS = new Set([
  // Legal suffixes & function words
  'llc', 'inc', 'corp', 'corporation', 'company', 'co', 'ltd', 'limited', 'pllc', 'pc', 'pa',
  'lp', 'llp', 'the', 'and', 'of', 'for', 'in', 'at', 'by', 'to', 'with', 'from',
  'group', 'holdings', 'holding', 'services', 'service', 'solutions', 'solution', 'associates',
  'associate', 'partners', 'partner', 'management', 'enterprises', 'enterprise', 'industries',
  'industry', 'consulting', 'consultants', 'advisors', 'agency', 'agencies', 'corporation',
  'systems', 'system', 'network', 'networks', 'office', 'offices', 'company',
  // Healthcare generic terms
  'center', 'centers', 'clinic', 'clinics', 'health', 'healthcare', 'care', 'cares', 'caring',
  'medical', 'medicine', 'therapy', 'therapies', 'therapeutic', 'behavioral', 'behavior',
  'autism', 'aba', 'physical', 'dental', 'dentist', 'dentistry', 'urgent', 'home', 'homecare',
  'rehab', 'rehabilitation', 'pediatric', 'pediatrics', 'orthopedic', 'orthopedics', 'surgical',
  'surgery', 'physicians', 'physician', 'affiliated', 'doctors', 'doctor', 'hospital', 'hospitals',
  'wellness', 'nursing', 'hospice', 'family', 'community', 'specialty', 'specialists', 'practice',
  'providers', 'provider', 'clinical', 'outpatient', 'mental', 'counseling', 'psychology',
  // Trucking, freight & fleet generic terms
  'truck', 'trucks', 'trucking', 'line', 'lines', 'freight', 'transport', 'transportation',
  'logistics', 'express', 'carrier', 'carriers', 'hauling', 'haulage', 'delivery', 'dispatch',
  'fleet', 'fleets', 'motor', 'motors', 'transit', 'moving', 'movers', 'shipping', 'cargo',
  'interstate', 'cartage', 'transfer', 'distribution', 'supply', 'chain', 'dedicated', 'heavy',
  'flatbed', 'reefer', 'refrigerated', 'tank', 'tanker', 'bulk', 'van', 'auto', 'automotive',
  // Construction & commercial trades generic terms
  'commercial', 'construction', 'construct', 'builders', 'builder', 'building', 'contracting',
  'contractor', 'contractors', 'hvac', 'plumbing', 'plumber', 'electric', 'electrical',
  'mechanical', 'roofing', 'roof', 'heating', 'cooling', 'air', 'conditioning', 'fire',
  'protection', 'security', 'solar', 'energy', 'engineering', 'engineers', 'design', 'architect',
  'development', 'developers', 'properties', 'property', 'realty', 'maintenance', 'facility',
  'facilities', 'industrial', 'manufacturing', 'metal', 'steel', 'concrete', 'paving', 'excavating',
  'painting', 'flooring', 'landscaping', 'restoration', 'remodeling', 'general', 'custom',
  // Generic modifiers & geography
  'american', 'america', 'national', 'nationwide', 'united', 'states', 'usa', 'us', 'current',
  'first', 'premier', 'elite', 'pro', 'plus', 'tri', 'metro', 'regional', 'central', 'north',
  'northern', 'south', 'southern', 'east', 'eastern', 'west', 'western', 'midwest', 'southeast',
  'southwest', 'northeast', 'northwest', 'coast', 'coastal', 'valley', 'bay', 'quality',
  'advanced', 'modern', 'integrated', 'comprehensive', 'total', 'complete', 'universal',
  'global', 'international', 'county', 'city', 'state', 'public', 'private', 'school', 'schools',
  'district', 'academy', 'institute', 'foundation', 'association', 'professional', 'direct',
  'best', 'top', 'prime', 'select', 'choice', 'preferred', 'trusted', 'reliable', 'superior',
  // All 50 U.S. state names
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut',
  'delaware', 'florida', 'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas',
  'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota',
  'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'hampshire', 'jersey', 'mexico',
  'york', 'carolina', 'dakota', 'ohio', 'oklahoma', 'oregon', 'pennsylvania', 'rhode', 'island',
  'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington', 'wisconsin', 'wyoming',
]);

const REJECT_LINK_PATH_RE =
  /\/(accessibility|newsroom|news|press|media|blog|blogs|article|articles|resource|resources|privacy|privacy-policy|terms|terms-of-use|terms-of-service|cookie|cookies|legal|disclaimer|sitemap|nondiscrimination|non-discrimination|patient-rights|hipaa|notice-of-privacy|events|webinars|faq|faqs|login|signin|sign-in|search|tag|category)(\/|$)/i;

const CLEAN_TEAM_PATH_RE =
  /^\/(leadership|our-leadership|executive-team|executives|management-team|our-team|team|about-us|about|who-we-are|our-company|company|our-story|providers|clinical-team|doctors)(\/|$)/i;

const CLEAN_TEAM_LABEL_RE =
  /\b(leadership|our team|meet the team|about us|executive team|who we are|our story|our company)\b/i;

const HOSTED_ATS_URL_RE =
  /(applitrack\.com|frontlineeducation\.com|tedk12\.com|powerschool\.com|teamtailor\.com|governmentjobs\.com|neogov\.com|myworkdayjobs\.com|myworkday\.com|greenhouse\.io|jobs\.lever\.co|ashbyhq\.com|schoolspring\.com|redrover\.com|olas\.org|recruitfront\.com|icims\.com|paycomonline\.net|workforcenow\.adp\.com|bamboohr\.com|smartrecruiters\.com|k12jobspot\.com|applytojob\.com|edjoin\.org|hireology\.com|applicantpro\.com|jobvite\.com|ultipro\.com|ukg\.net|paylocity\.com|taleo\.net|talentreef\.com|breezy\.hr|workable\.com|recruitee\.com|dayforcehcm\.com)/i;

const HOSTED_PORTAL_URL_RE =
  /(mychart|athenahealth\.com|athena\.io|modmed\.com|ema\.md|eclinicalworks|healow\.com|nextgen\.com|nextmd\.com|simplepractice\.com|kareo\.com|tebra\.com|drchrono\.com|patientfusion\.com|dentrix|opendental|curvehero\.com|phreesia\.com|klara\.com|janeapp\.com|webpt\.com|promptemr\.com|centralreach\.com|rethinkbehavioralhealth\.com|therapynotes\.com|valant\.io|followmyhealth|myhealthrecord|servicetitan\.com|housecallpro\.com|jobber\.com|toasttab\.com|olo\.com)/i;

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

export function significantTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !GENERIC_TOKENS.has(w));
}

export function brandMatchesCandidate(companyName, candidateTitle, candidateDomain) {
  const companyToks = significantTokens(companyName);
  // If the legal name has NO distinctive brand words (e.g. "ABA Cares of Florida LLC",
  // "American Line Truck LLC", "Autism Therapeutic Services"), never blindly guess from Maps!
  if (companyToks.length === 0) return false;

  const titleNorm = String(candidateTitle || '').toLowerCase();
  const domBase = String(candidateDomain || '')
    .toLowerCase()
    .replace(/\.[a-z0-9.-]+$/, '');

  const hits = companyToks.filter((t) => {
    const wordRe = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return wordRe.test(titleNorm) || (t.length >= 4 && domBase.includes(t));
  });

  if (hits.length === 0) return false;

  // For single-token brand names, ensure the candidate isn't a totally different leading brand
  // (e.g., "Pioneer Truck Lines" vs "Line Truck")
  const candidateToks = significantTokens(candidateTitle || domBase);
  if (companyToks.length === 1 && candidateToks.length >= 2) {
    const firstCand = candidateToks[0];
    if (firstCand !== companyToks[0] && !domBase.startsWith(companyToks[0])) {
      return false;
    }
  }

  return hits.length / companyToks.length >= 0.5;
}

/**
 * Validates that a Sonar-returned domain/DBA is plausibly tied to the legal entity
 * and not a different generic-named company (e.g. "ABA Cares of Florida" != "ABA Centers of Florida").
 */
export function validateSonarDomainMatch(companyName, sonarHit) {
  if (!sonarHit?.domain) return false;
  const companyToks = significantTokens(companyName);
  const dbaName = String(sonarHit.dbaBrand || '').trim();
  const reason = String(sonarHit.reason || '').toLowerCase();

  // If the legal name has NO distinctive brand tokens (like "ABA Cares of Florida LLC"
  // or "American Line Truck LLC"), require Sonar to explicitly state a legal-entity/subsidiary/DBA link
  // rather than fuzzy name similarity, AND reject known generic word swaps ("cares" vs "centers").
  if (companyToks.length === 0) {
    const legalLower = String(companyName || '').toLowerCase();
    const dbaLower = dbaName.toLowerCase();
    if (
      legalLower.includes('aba cares') &&
      (dbaLower.includes('aba centers') || sonarHit.domain.includes('abacenters'))
    ) {
      return false;
    }
    const explicitLegalLink =
      /(subsidiary|doing business as|\bdba\b|legal name|parent company|affiliated entity|operates as|brand name for|registered under)/i.test(
        reason,
      );
    if (!explicitLegalLink) return false;
  }

  // If the company DOES have distinctive tokens, either brand matches OR Sonar explicitly documents subsidiary/DBA
  if (companyToks.length > 0) {
    const directMatch = brandMatchesCandidate(companyName, dbaName || sonarHit.domain, sonarHit.domain);
    if (directMatch) return true;
    const explicitLegalLink =
      /(subsidiary|doing business as|\bdba\b|legal name|parent company|operates as|known as|affiliated)/i.test(
        reason,
      );
    return explicitLegalLink;
  }

  return true;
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
      // 403/405/503 often means live site behind Cloudflare/WAF (Playwright can still read it)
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

export function isCleanTeamPageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.toLowerCase();
    if (REJECT_LINK_PATH_RE.test(pathname)) return false;
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 0) return true;
    if (segments.length > 2) return false;
    return CLEAN_TEAM_PATH_RE.test(pathname);
  } catch {
    return false;
  }
}

export function extractInterestingLinksFromHtml(baseUrl, html) {
  const out = { external_links: [] };
  if (!html || !baseUrl) return out;
  const baseHost = cleanRootDomain(baseUrl);
  const hrefRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const seenExt = new Set();
  let match;

  while ((match = hrefRe.exec(html)) !== null) {
    const href = match[1].trim();
    const label = match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) {
      continue;
    }
    let abs;
    let parsed;
    try {
      parsed = new URL(href, baseUrl);
      abs = parsed.toString();
    } catch {
      continue;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname.toLowerCase();
    const labelLower = label.toLowerCase();

    // Off-domain hosted ATS / careers & EHR / patient portals
    if (host !== baseHost) {
      const isAts = HOSTED_ATS_URL_RE.test(abs);
      const isPortal = HOSTED_PORTAL_URL_RE.test(abs);
      if (isAts || isPortal || /\b(careers?|jobs?|employment|open positions|apply now|patient portal)\b/i.test(labelLower)) {
        if (!seenExt.has(abs) && out.external_links.length < 30) {
          seenExt.add(abs);
          out.external_links.push({
            url: abs,
            text: label.slice(0, 80),
            kind: isAts ? 'ats' : isPortal ? 'portal' : 'careers',
          });
        }
        if (isAts && !out.careers_url) out.careers_url = abs;
        if (isPortal && !out.portal_url) out.portal_url = abs;
      }
      continue;
    }

    // Same-origin links: reject accessibility/newsroom/privacy/terms/legal/blog paths
    if (REJECT_LINK_PATH_RE.test(pathname)) continue;
    const segments = pathname.split('/').filter(Boolean);

    if (!out.team_page_url && segments.length <= 2) {
      const cleanPath = CLEAN_TEAM_PATH_RE.test(pathname);
      const cleanLabel =
        CLEAN_TEAM_LABEL_RE.test(labelLower) &&
        !/(accessibility|news|press|privacy|terms|contact|careers|jobs|blog|faq)/i.test(pathname);
      if (cleanPath || cleanLabel) {
        out.team_page_url = abs;
      }
    }

    if (
      !out.locations_url &&
      (/\/(locations?|clinics?|offices?|centers?|find-a-location|service-areas?|branches?|terminals?)(\/|$)/i.test(pathname) ||
        /\b(locations|our clinics|find a location|offices|branches|terminals)\b/i.test(labelLower))
    ) {
      out.locations_url = abs;
    }

    if (
      !out.careers_url &&
      (/\/(careers?|jobs?|employment|join-our-team|open-positions|work-with-us|hiring)(\/|$)/i.test(pathname) ||
        /\b(careers|jobs|join our team|employment|open positions|now hiring)\b/i.test(labelLower))
    ) {
      out.careers_url = abs;
    }

    if (
      !out.services_url &&
      /\/(services?|specialties|treatments?|solutions?|capabilities|what-we-do|commercial|programs?)(\/|$)/i.test(pathname)
    ) {
      out.services_url = abs;
    }

    if (!out.portal_url && HOSTED_PORTAL_URL_RE.test(abs)) {
      out.portal_url = abs;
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
    'Find the official corporate parent website domain (handling legal LLC -> consumer DBA brand name mappings) for this exact U.S. business:',
    `Legal Organization Name: ${companyName}`,
    `Location: ${[city, state].filter(Boolean).join(', ') || 'United States'}`,
    specialty ? `Industry / Specialty: ${specialty}` : null,
    locationCount > 1 ? `Registered Locations: ${locationCount} sites` : null,
    'STRICT RULES:',
    '- Only return a domain if you are highly confident it belongs to this EXACT legal entity or its verified parent brand DBA.',
    '- NEVER guess a different company that merely shares generic words (e.g., "ABA Cares of Florida" is NOT "ABA Centers of Florida"; "American Line Truck" is NOT "Pioneer Truck Lines").',
    '- NEVER return directory sites (Yelp, Facebook, LinkedIn, Healthgrades, NPIDB, YellowPages, Bizapedia, ZoomInfo, BBB, NPIProfile, SAFER).',
    '- If uncertain, return {"domain": null, "dba_brand": null, "reason": "not_confirmed"}.',
    'Return ONLY valid JSON: {"domain": "example.com" | null, "dba_brand": "Brand Name or null", "reason": "short factual explanation"}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const { content } = await openRouterChat({
      model: getDefaultSearchModel(),
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
      maxTokens: 250,
    });
    const parsed = extractJsonObject(content);
    const candidate = cleanRootDomain(parsed?.domain);
    if (!candidate) return null;
    const hit = {
      domain: candidate,
      dbaBrand: parsed?.dba_brand || null,
      reason: parsed?.reason || '',
      source: 'openrouter_search',
    };
    if (!validateSonarDomainMatch(companyName, hit)) {
      return null;
    }
    return hit;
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
        servicesUrl: links.services_url || null,
        portalUrl: links.portal_url || null,
        externalLinks: links.external_links || [],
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
        servicesUrl: links.services_url || null,
        portalUrl: links.portal_url || null,
        externalLinks: links.external_links || [],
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
        servicesUrl: links.services_url || null,
        portalUrl: links.portal_url || null,
        externalLinks: links.external_links || [],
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
    servicesUrl: null,
    portalUrl: null,
    externalLinks: [],
    mapsMeta: null,
    resolutionSource: 'not_found',
  };
}
