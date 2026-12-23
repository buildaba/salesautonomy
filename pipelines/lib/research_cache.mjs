/**
 * Sales Autonomy — 30-Day Incremental Entity Research Cache
 *
 * Caches website verification & custom-column extraction results keyed by:
 *   `(root_domain, columns_hash)` + `content_sha256` + 30-day TTL (`expires_at`).
 *
 * Primary store: Supabase `public.entity_research_cache` (shared across CI matrix runners).
 * Fallback store: local JSON cache (`out/.cache/entity_research_cache.json`) for offline runs.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { cleanRootDomain } from './domain_resolver.mjs';
import { curlRequest, loadProjectEnv } from './http_client.mjs';

const DEFAULT_TTL_DAYS = 30;
const LOCAL_CACHE_PATH = path.resolve(process.cwd(), 'out/.cache/entity_research_cache.json');

const localCacheByPath = new Map();

function sha256(str) {
  return crypto.createHash('sha256').update(String(str || ''), 'utf8').digest('hex');
}

export function computeColumnsHash({ vertical = '', fitRules = '', requestedColumns = [] } = {}) {
  const normalizedCols = (Array.isArray(requestedColumns) ? requestedColumns : [])
    .map((c) => String(c || '').trim().toLowerCase())
    .filter(Boolean)
    .sort();
  return sha256(
    JSON.stringify({
      vertical: String(vertical || '').trim().toUpperCase(),
      fit_rules: String(fitRules || '').trim().toLowerCase(),
      columns: normalizedCols,
    }),
  ).slice(0, 32);
}

export function computeContentHash(pageText, techSignatures = {}) {
  return sha256(
    JSON.stringify({
      text: String(pageText || '').replace(/\s+/g, ' ').trim().slice(0, 12000),
      tech: techSignatures || {},
    }),
  );
}

function getSupabaseEnv() {
  loadProjectEnv();
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey || baseUrl.includes('localhost:54321')) return null;
  return { baseUrl, serviceKey };
}

function loadLocalCache(cachePath = LOCAL_CACHE_PATH) {
  if (localCacheByPath.has(cachePath)) return localCacheByPath.get(cachePath);
  try {
    if (fs.existsSync(cachePath)) {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        localCacheByPath.set(cachePath, parsed);
        return parsed;
      }
    }
  } catch {
    // ignore corrupt local cache
  }
  const empty = {};
  localCacheByPath.set(cachePath, empty);
  return empty;
}

function saveLocalCache(cachePath = LOCAL_CACHE_PATH) {
  let cacheObj = localCacheByPath.get(cachePath);
  if (!cacheObj) return;
  try {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    // Cap local cache size to 5,000 entries
    const entries = Object.entries(cacheObj);
    if (entries.length > 5000) {
      entries.sort((a, b) => String(b[1]?.checked_at || '').localeCompare(String(a[1]?.checked_at || '')));
      cacheObj = Object.fromEntries(entries.slice(0, 5000));
      localCacheByPath.set(cachePath, cacheObj);
    }
    const tmpPath = `${cachePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, `${JSON.stringify(cacheObj, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpPath, cachePath);
  } catch {
    // non-fatal
  }
}

async function supabaseCall(env, method, endpoint, body = undefined) {
  const url = `${env.baseUrl}/rest/v1/${endpoint}`;
  const headers = {
    apikey: env.serviceKey,
    Authorization: `Bearer ${env.serviceKey}`,
    ...(body !== undefined ? { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' } : {}),
  };
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch {
    return curlRequest(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : null,
      timeoutSec: 10,
    });
  }
}

/**
 * Looks up a valid, unexpired research cache entry for `(rootDomain, columnsHash)`.
 * If `contentSha256` is provided, requires matching content hash unless `acceptTtlOnly` is true.
 */
export async function getCachedResearch({
  domain,
  columnsHash,
  contentSha256 = null,
  acceptTtlOnly = false,
  useSupabase = true,
  localCachePath = LOCAL_CACHE_PATH,
  nowMs = Date.now(),
}) {
  const rootDomain = cleanRootDomain(domain);
  if (!rootDomain || !columnsHash) return null;

  const isFresh = (entry) => {
    if (!entry || !entry.research_payload) return false;
    const expMs = Date.parse(entry.expires_at || '');
    if (!Number.isFinite(expMs) || expMs <= nowMs) return false;
    if (contentSha256 && !acceptTtlOnly && entry.content_sha256 && entry.content_sha256 !== contentSha256) {
      return false;
    }
    return true;
  };

  const cacheKey = `${rootDomain}::${columnsHash}`;
  const local = loadLocalCache(localCachePath);
  if (isFresh(local[cacheKey])) {
    return { ...local[cacheKey], cache_source: 'local_cache' };
  }

  if (useSupabase) {
    const env = getSupabaseEnv();
    if (env) {
      try {
        const endpoint = `entity_research_cache?root_domain=eq.${encodeURIComponent(rootDomain)}&columns_hash=eq.${encodeURIComponent(columnsHash)}&limit=1`;
        const res = await supabaseCall(env, 'GET', endpoint);
        if (res.ok && res.text) {
          const rows = JSON.parse(res.text);
          const row = Array.isArray(rows) ? rows[0] : null;
          if (isFresh(row)) {
            local[cacheKey] = row;
            return { ...row, cache_source: 'supabase_cache' };
          }
        }
      } catch {
        // fail open on cache miss
      }
    }
  }

  return null;
}

/**
 * Stores a fresh research result with a 30-day TTL in local cache + Supabase `entity_research_cache`.
 */
export async function setCachedResearch({
  domain,
  columnsHash,
  contentSha256,
  finalUrl = null,
  researchPayload,
  discoveredLinks = {},
  techSignatures = {},
  ttlDays = DEFAULT_TTL_DAYS,
  useSupabase = true,
  localCachePath = LOCAL_CACHE_PATH,
}) {
  const rootDomain = cleanRootDomain(domain);
  if (!rootDomain || !columnsHash || !researchPayload) return false;

  const now = new Date();
  const expiresAt = new Date(now.getTime() + Math.max(1, ttlDays) * 86400_000).toISOString();
  const entry = {
    root_domain: rootDomain,
    columns_hash: columnsHash,
    content_sha256: contentSha256 || sha256(JSON.stringify(researchPayload)),
    final_url: finalUrl || `https://${rootDomain}`,
    research_payload: researchPayload,
    discovered_links: discoveredLinks || {},
    tech_signatures: techSignatures || {},
    checked_at: now.toISOString(),
    expires_at: expiresAt,
  };

  const local = loadLocalCache(localCachePath);
  local[`${rootDomain}::${columnsHash}`] = entry;
  saveLocalCache(localCachePath);

  if (useSupabase) {
    const env = getSupabaseEnv();
    if (env) {
      try {
        await supabaseCall(
          env,
          'POST',
          'entity_research_cache?on_conflict=root_domain,columns_hash',
          [entry],
        );
      } catch {
        // non-fatal if table not yet migrated
      }
    }
  }

  return true;
}
