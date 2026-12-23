#!/usr/bin/env node
/**
 * Sales Autonomy — Live 2-Hop K-12 District & Career Page ATS/LMS/ERP Fingerprinter
 *
 * P1 + P2 fixes:
 *   - Accepts `--states TX,OH,IL` without crashing with `Missing --input`: automatically loads
 *     or syncs official NCES CCD district records (`pipelines/syncers/sync_nces_k12.mjs`) with
 *     verified enrollment & school counts!
 *   - Uses upgraded `playwright_pool.mjs` + off-domain hosted ATS links (`external_links`) so
 *     hosted ATS platforms (`applitrack.com`, `greenhouse.io`, `myworkdayjobs.com`, etc.) are
 *     NEVER dropped.
 *   - Detects 30+ ATS platforms PLUS K-12 LMS/SIS/ERP tools (Canvas, Schoology, PowerSchool SIS,
 *     Infinite Campus, Skyward, Tyler Munis, Finalsite, ParentSquare) AND open-role volume!
 *
 * Usage:
 *   node pipelines/ingestors/ingest_k12_web_tech.mjs \
 *     [--input ./districts_seed.csv] [--states TX,OH] [--min-enrollment 1500] \
 *     --out ./out/seed_k12_ats.csv [--concurrency 4] [--limit 50]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { httpText } from '../lib/http_client.mjs';
import {
  closePlaywrightPool,
  estimateOpenRolesFromPage,
  fetchViaPlaywright,
  stripHtmlToText,
} from '../lib/web_researcher.mjs';
import { cleanRootDomain } from '../lib/domain_resolver.mjs';
import { parseCliArgs, writeCanonicalCsv } from './csv_utils.mjs';
import { DEFAULT_NCES_CSV, fetchNcesDistrictDomain, syncNcesDistricts } from '../syncers/sync_nces_k12.mjs';

const ATS_SIGNATURES = [
  ['Frontline/AppliTrack', [/applitrack\.com/i, /frontlineeducation\.com/i, /Powered\s+by\s+Frontline/i]],
  ['TalentEd/PowerSchool', [/tedk12\.com/i, /powerschool\.com\/talent/i, /TalentEd.*Recruit/i]],
  ['Teamtailor', [/teamtailor\.com/i, /Powered\s+by\s+Teamtailor/i]],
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
  ['Paylocity', [/recruiting\.paylocity/i]],
  ['Oracle/Taleo', [/taleo\.net/i]],
  ['TalentReef', [/talentreef\.com/i]],
  ['Breezy HR', [/breezy\.hr/i]],
  ['Workable', [/apply\.workable\.com/i]],
  ['Dayforce', [/dayforcehcm\.com/i]],
];

const LMS_ERP_SIGNATURES = [
  ['Canvas LMS', [/instructure\.com/i, /canvaslms/i]],
  ['Schoology', [/schoology\.com/i]],
  ['PowerSchool SIS', [/powerschool\.com/i, /\/public\/home\.html.*powerschool/i]],
  ['Infinite Campus', [/infinitecampus\.org/i, /campus\/portal/i]],
  ['Skyward', [/skyward\.com/i, /skyward\.iscorp\.com/i]],
  ['Tyler Munis', [/munis\./i, /tylertech\.com/i]],
  ['Finalsite', [/finalsite\.com/i, /fsEl_/i]],
  ['ParentSquare', [/parentsquare\.com/i]],
  ['Blackboard', [/blackboard\.com/i, /schoolwires\.net/i]],
  ['Clever', [/clever\.com/i]],
];

const CAREER_ANCHOR_RE =
  /(employment|careers?|jobs?|work for us|join our team|human resources|\bhr\b|apply|open positions|vacancies|hiring)/i;

function parseSimpleCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else if (ch === '"') {
          inQ = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseLine(lines[0]).map((h) =>
    h.replace(/^\uFEFF/, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
  );
  return lines.slice(1).map((line) => {
    const cols = parseLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = cols[i] ?? '';
    });
    return obj;
  });
}

export function detectAts(html, url) {
  const hay = `${html || ''}\n${url || ''}`;
  for (const [name, patterns] of ATS_SIGNATURES) {
    for (const re of patterns) {
      if (re.test(hay)) return name;
    }
  }
  return null;
}

export function detectLmsErp(html, url) {
  const hay = `${html || ''}\n${url || ''}`;
  const found = [];
  for (const [name, patterns] of LMS_ERP_SIGNATURES) {
    if (patterns.some((re) => re.test(hay))) found.push(name);
  }
  return found;
}

function extractCareerLinks(html, baseUrl) {
  const links = [];
  const seen = new Set();
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html || '')) !== null) {
    const href = m[1].trim();
    const label = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    let abs;
    try {
      abs = new URL(href, baseUrl).toString();
    } catch {
      continue;
    }
    if (seen.has(abs)) continue;
    if (CAREER_ANCHOR_RE.test(label) || CAREER_ANCHOR_RE.test(abs) || detectAts('', abs)) {
      seen.add(abs);
      links.push({ url: abs, label: label.slice(0, 60) || 'careers' });
    }
  }
  return links.slice(0, 6);
}

async function scanWebsiteForAts(rawDomain) {
  const domain = cleanRootDomain(rawDomain);
  if (!domain) {
    return {
      domain: '',
      ats: 'not_verified',
      lmsErp: [],
      openRolesCount: null,
      careersUrl: '',
      method: 'invalid_domain',
      live: false,
    };
  }

  let homeHtml = '';
  let finalUrl = `https://${domain}`;
  try {
    const res = await httpText(finalUrl, { timeoutSec: 12 });
    if (res.ok) {
      homeHtml = res.text;
      finalUrl = res.finalUrl || finalUrl;
    }
  } catch {
    // fallback below
  }

  if (!homeHtml || homeHtml.length < 400) {
    const pw = await fetchViaPlaywright(finalUrl);
    if (pw.ok) {
      finalUrl = pw.final_url || finalUrl;
      const extUrls = (pw.external_links || []).map((l) => l.url);
      const assetHay = [...extUrls, ...(pw.asset_urls || []), pw.text || ''].join('\n');
      const lmsErp = detectLmsErp(assetHay, finalUrl);

      // Check off-domain hosted ATS links captured by upgraded playwright_fetch.py
      for (const ext of pw.external_links || []) {
        const extAts = detectAts('', ext.url);
        if (extAts) {
          let openRolesCount = null;
          try {
            const cRes = await httpText(ext.url, { timeoutSec: 10 });
            if (cRes.ok) openRolesCount = estimateOpenRolesFromPage(stripHtmlToText(cRes.text), cRes.text).count;
          } catch {
            // non-fatal
          }
          return {
            domain,
            ats: extAts,
            lmsErp,
            openRolesCount,
            careersUrl: ext.url,
            method: 'playwright_external_ats',
            live: true,
          };
        }
      }

      if (pw.discovered_links?.careers_url) {
        const directAts = detectAts('', pw.discovered_links.careers_url);
        if (directAts) {
          return {
            domain,
            ats: directAts,
            lmsErp,
            openRolesCount: null,
            careersUrl: pw.discovered_links.careers_url,
            method: 'playwright_nav',
            live: true,
          };
        }
        try {
          const cRes = await httpText(pw.discovered_links.careers_url, { timeoutSec: 10 });
          const cAts = detectAts(cRes.text, cRes.finalUrl);
          const est = estimateOpenRolesFromPage(stripHtmlToText(cRes.text), cRes.text);
          if (cAts) {
            return {
              domain,
              ats: cAts,
              lmsErp,
              openRolesCount: est.count,
              careersUrl: cRes.finalUrl,
              method: 'playwright_careers_page',
              live: true,
            };
          }
        } catch {
          // continue
        }
      }
      return {
        domain,
        ats: 'no_ats_detected',
        lmsErp,
        openRolesCount: null,
        careersUrl: pw.discovered_links?.careers_url || finalUrl,
        method: 'playwright_scanned',
        live: true,
      };
    }
    return {
      domain,
      ats: 'not_verified',
      lmsErp: [],
      openRolesCount: null,
      careersUrl: '',
      method: 'unreachable',
      live: false,
    };
  }

  const lmsErp = detectLmsErp(homeHtml, finalUrl);
  const homeAts = detectAts(homeHtml, finalUrl);
  if (homeAts) {
    return {
      domain,
      ats: homeAts,
      lmsErp,
      openRolesCount: estimateOpenRolesFromPage(stripHtmlToText(homeHtml), homeHtml).count,
      careersUrl: finalUrl,
      method: 'homepage',
      live: true,
    };
  }

  const hop1Links = extractCareerLinks(homeHtml, finalUrl);
  let bestOpenRoles = null;
  for (const link of hop1Links) {
    const urlAts = detectAts('', link.url);
    if (urlAts) {
      let openRolesCount = null;
      try {
        const r = await httpText(link.url, { timeoutSec: 10 });
        if (r.ok) openRolesCount = estimateOpenRolesFromPage(stripHtmlToText(r.text), r.text).count;
      } catch {
        // non-fatal
      }
      return {
        domain,
        ats: urlAts,
        lmsErp,
        openRolesCount,
        careersUrl: link.url,
        method: `nav_link:${link.label}`,
        live: true,
      };
    }
    try {
      const r1 = await httpText(link.url, { timeoutSec: 10 });
      const est1 = estimateOpenRolesFromPage(stripHtmlToText(r1.text), r1.text);
      if (est1.count !== null && bestOpenRoles === null) bestOpenRoles = est1.count;
      const ats1 = detectAts(r1.text, r1.finalUrl);
      if (ats1) {
        return {
          domain,
          ats: ats1,
          lmsErp,
          openRolesCount: est1.count,
          careersUrl: r1.finalUrl,
          method: `career_page:${link.label}`,
          live: true,
        };
      }

      const hop2Links = extractCareerLinks(r1.text, r1.finalUrl).slice(0, 3);
      for (const sub of hop2Links) {
        const subUrlAts = detectAts('', sub.url);
        if (subUrlAts) {
          return {
            domain,
            ats: subUrlAts,
            lmsErp,
            openRolesCount: bestOpenRoles,
            careersUrl: sub.url,
            method: `2hop:${sub.label}`,
            live: true,
          };
        }
        try {
          const r2 = await httpText(sub.url, { timeoutSec: 8 });
          const ats2 = detectAts(r2.text, r2.finalUrl);
          const est2 = estimateOpenRolesFromPage(stripHtmlToText(r2.text), r2.text);
          if (ats2) {
            return {
              domain,
              ats: ats2,
              lmsErp,
              openRolesCount: est2.count ?? bestOpenRoles,
              careersUrl: r2.finalUrl,
              method: `2hop_page:${sub.label}`,
              live: true,
            };
          }
        } catch {
          // continue
        }
      }
    } catch {
      // continue
    }
  }

  return {
    domain,
    ats: 'no_ats_detected',
    lmsErp,
    openRolesCount: bestOpenRoles,
    careersUrl: hop1Links[0]?.url || finalUrl,
    method: 'scanned_2hop',
    live: true,
  };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_k12_web_tech.mjs --out <out.csv> [--input <seed.csv>] [--states TX,OH] [--min-enrollment 500] [--concurrency 4] [--limit 50]',
    );
    process.exit(1);
  }

  const stateList = args.states
    ? String(args.states).split(',').map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z]{2}$/.test(s))
    : [];
  const stateSet = stateList.length > 0 ? new Set(stateList) : null;

  let inputCsvPath = args.input ? path.resolve(String(args.input)) : null;
  if (!inputCsvPath) {
    let needsSync = Boolean(args['auto-sync']) || !fs.existsSync(DEFAULT_NCES_CSV);
    if (!needsSync && stateList.length > 0) {
      const existingRows = parseSimpleCsv(fs.readFileSync(DEFAULT_NCES_CSV, 'utf8'));
      const presentStates = new Set(
        existingRows.map((r) => String(r.state || r.hq_state || '').trim().toUpperCase()),
      );
      if (stateList.some((st) => !presentStates.has(st))) {
        needsSync = true;
      }
    }
    if (needsSync) {
      const synced = await syncNcesDistricts({
        states: stateList,
        minEnrollment: Number.parseInt(String(args['min-enrollment'] || '500'), 10) || 500,
        outCsv: DEFAULT_NCES_CSV,
      });
      inputCsvPath = synced.csv_path;
    } else {
      inputCsvPath = DEFAULT_NCES_CSV;
    }
  }

  let rawRows = parseSimpleCsv(fs.readFileSync(inputCsvPath, 'utf8'));
  if (stateSet) {
    rawRows = rawRows.filter((r) => stateSet.has(String(r.state || r.hq_state || '').trim().toUpperCase()));
  }

  const limit = args.limit ? Math.max(1, Number.parseInt(String(args.limit), 10) || rawRows.length) : rawRows.length;
  const concurrency = Math.max(1, Math.min(8, Number.parseInt(String(args.concurrency || '4'), 10) || 4));
  const targets = rawRows.slice(0, limit);

  const results = new Array(targets.length);
  let cursor = 0;
  async function worker() {
    while (cursor < targets.length) {
      const idx = cursor;
      cursor += 1;
      const row = targets[idx];
      const name = row.company_name || row.parent_company || row.name || row.district_name || '';
      const ncesId = String(row.nces_id || row.leaid || '').trim();
      let rawDom = row.domain || row.website || row.url || '';
      if (!rawDom && ncesId) {
        rawDom = await fetchNcesDistrictDomain(ncesId);
      }
      const scan = await scanWebsiteForAts(rawDom);
      const detected = scan.ats !== 'no_ats_detected' && scan.ats !== 'not_verified';
      const enrollment = Number.parseInt(String(row.enrollment_total || row.enrollment || '0'), 10) || 0;
      const lmsSummary = scan.lmsErp.length > 0 ? scan.lmsErp.join('; ') : 'not_detected';

      results[idx] = {
        ...(ncesId ? { external_account_id: `sa_nces_${ncesId}`, nces_id: ncesId } : {}),
        company_name: name,
        domain: scan.domain,
        city: row.city || row.hq_city || '',
        state: (row.state || row.hq_state || '').toUpperCase(),
        locations: Number.parseInt(String(row.locations || row.schools_count || row.schools || '1'), 10) || 1,
        source_url: scan.careersUrl || row.source_url || (scan.domain ? `https://${scan.domain}` : ''),
        raw_fact: detected
          ? `${name} runs ${scan.ats} on its active public careers portal (${scan.careersUrl})${scan.openRolesCount ? ` with ~${scan.openRolesCount} open roles` : ''}${enrollment > 0 ? ` (${enrollment.toLocaleString()} students)` : ''}.`
          : `${name} website ${scan.live ? 'verified live' : 'was unreachable'} during 2-hop careers portal audit (${scan.ats}${enrollment > 0 ? `; ${enrollment.toLocaleString()} students` : ''}).`,
        priority_score: detected ? 90 : scan.live ? 72 : 40,
        current_ats: scan.ats,
        lms_or_erp: lmsSummary,
        open_roles_count: scan.openRolesCount ?? '',
        enrollment_total: enrollment || '',
        careers_url: scan.careersUrl,
        detection_method: scan.method,
        website_live: scan.live ? 'true' : 'false',
      };
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, targets.length)) }, () => worker()));
  } finally {
    closePlaywrightPool();
  }

  const headers = [
    'external_account_id',
    'nces_id',
    'company_name',
    'domain',
    'city',
    'state',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'current_ats',
    'lms_or_erp',
    'open_roles_count',
    'enrollment_total',
    'careers_url',
    'detection_method',
    'website_live',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, results.filter((r) => r && r.company_name));
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'k12_web_tech',
        input_source: inputCsvPath,
        scanned: results.length,
        ats_detected: results.filter((r) => r && r.current_ats !== 'no_ats_detected' && r.current_ats !== 'not_verified').length,
        with_open_roles: results.filter((r) => r && r.open_roles_count !== '').length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Web Tech / ATS ingestor failed:', err.message);
    process.exit(1);
  });
}
