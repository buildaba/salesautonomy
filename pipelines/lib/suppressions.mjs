/**
 * Sales Autonomy — Unified Authoritative Corporate Domain Suppression Loader
 *
 * Eliminates the privacy suppression split-brain by merging:
 *   1. Local static `pipelines/domain_suppressions.json`
 *   2. Live Supabase `public.domain_suppressions` (populated by `/api/privacy/request`)
 *   3. Optional per-client exclusion file (`.txt`, `.csv`, `.json`)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanRootDomain } from './domain_resolver.mjs';
import { curlRequest, loadProjectEnv } from './http_client.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_SUPPRESSION_FILE = path.resolve(__dirname, '..', 'domain_suppressions.json');

export function parseSuppressionFile(filePath) {
  const out = new Set();
  if (!filePath) return out;
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) return out;

  const raw = fs.readFileSync(resolved, 'utf8');
  if (resolved.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.excluded_domains)
        ? parsed.excluded_domains
        : Array.isArray(parsed.suppressed_domains)
          ? parsed.suppressed_domains
          : Array.isArray(parsed.domains)
            ? parsed.domains
            : [];
    for (const item of items) {
      const val =
        typeof item === 'string'
          ? item
          : item?.root_domain || item?.domain || item?.website || item?.url || '';
      const d = cleanRootDomain(val);
      if (d) out.add(d);
    }
    return out;
  }

  // Plain text or CSV: extract domains cleanly across lines, commas, semicolons, tabs
  for (const token of raw.split(/[\r\n,;\t]+/)) {
    const cleaned = token.replace(/^["'\s]+|["'\s]+$/g, '');
    if (!cleaned || cleaned.startsWith('#') || !cleaned.includes('.')) continue;
    const d = cleanRootDomain(cleaned);
    if (d) out.add(d);
  }
  return out;
}

/**
 * Queries live Supabase `public.domain_suppressions` paginated in 1,000-row chunks.
 * Safe no-op when Supabase env vars are absent (offline / local tests).
 */
export async function fetchLiveSupabaseSuppressions() {
  loadProjectEnv();
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const domains = new Set();

  if (!baseUrl || !serviceKey || baseUrl.includes('localhost:54321')) {
    return { domains, source: 'offline_no_env', error: null };
  }

  const pageSize = 1000;
  let offset = 0;

  try {
    while (true) {
      const url = `${baseUrl}/rest/v1/domain_suppressions?select=root_domain&order=root_domain.asc`;
      const headers = {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Range-Unit': 'items',
        Range: `${offset}-${offset + pageSize - 1}`,
      };

      let ok = false;
      let status = 0;
      let text = '';
      try {
        const res = await fetch(url, { headers, signal: AbortSignal.timeout(12_000) });
        ok = res.ok;
        status = res.status;
        text = await res.text();
      } catch {
        const fallback = await curlRequest(url, { method: 'GET', headers, timeoutSec: 12 });
        ok = fallback.ok;
        status = fallback.status;
        text = fallback.text;
      }

      if (status === 416) break;
      if (!ok) {
        return { domains, source: 'supabase_error', error: `HTTP ${status}: ${text.slice(0, 160)}` };
      }

      const rows = text ? JSON.parse(text) : [];
      if (!Array.isArray(rows) || rows.length === 0) break;
      for (const row of rows) {
        const d = cleanRootDomain(row?.root_domain);
        if (d) domains.add(d);
      }
      if (rows.length < pageSize) break;
      offset += pageSize;
    }

    return { domains, source: 'supabase_live', error: null };
  } catch (err) {
    return { domains, source: 'supabase_error', error: err.message };
  }
}

/**
 * Loads the complete authoritative suppression set:
 *   local default `domain_suppressions.json` + optional explicit file + live Supabase `domain_suppressions`.
 */
export async function loadAuthoritativeSuppressions({
  suppressionFile = DEFAULT_SUPPRESSION_FILE,
  extraExcludeFile = null,
  includeLiveSupabase = true,
} = {}) {
  const merged = new Set();

  if (suppressionFile && fs.existsSync(path.resolve(suppressionFile))) {
    try {
      for (const d of parseSuppressionFile(suppressionFile)) merged.add(d);
    } catch {
      // preserve resilience if local file is malformed
    }
  }

  if (extraExcludeFile) {
    const resolved = path.resolve(extraExcludeFile);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Exclude domains file not found: ${resolved}`);
    }
    for (const d of parseSuppressionFile(resolved)) merged.add(d);
  }

  let liveMeta = { source: 'skipped', count: 0, error: null };
  if (includeLiveSupabase) {
    const live = await fetchLiveSupabaseSuppressions();
    for (const d of live.domains) merged.add(d);
    liveMeta = { source: live.source, count: live.domains.size, error: live.error };
  }

  return { domains: merged, liveMeta };
}

export function isDomainSuppressed(domain, excludedSet) {
  if (!domain || !excludedSet || excludedSet.size === 0) return false;
  const norm = cleanRootDomain(domain);
  if (!norm) return false;
  if (excludedSet.has(norm)) return true;
  for (const suppressed of excludedSet) {
    if (norm.endsWith(`.${suppressed}`)) return true;
  }
  return false;
}
