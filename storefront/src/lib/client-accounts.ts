import crypto from 'crypto';
import {
  getAllCanonicalVaultSignals,
  type CanonicalSignalDelta,
} from '../../services/compliance-engine';
import { normalizeRootDomain } from '@/lib/crypto-vault';
import {
  getSupabaseAdmin,
  isStateAllowed,
  isVerticalAllowed,
  type TenantContext,
} from '@/lib/tenant-auth';

export type DataSource = 'supabase_live' | 'sandbox_catalog';

/**
 * Pure Corporate / Entity Account Record (Zero Personal PII).
 * Keeps raw observed facts strictly separated from the qualification rule passed.
 */
export interface EntityAccountRecord {
  account_id: string;
  vertical: string;
  parent_company: string;
  domain: string | null;
  hq_city: string | null;
  hq_state: string | null;
  operating_states: string[];
  location_count: number;
  enrichment_ready: {
    domain: string | null;
    team_page_url: string | null;
    target_buyer_titles: string[];
  };
  custom_fit_fields: Record<string, string | number | boolean | null>;
  custom_fit_evidence?: Record<string, { value?: unknown; proof_url?: string | null; evidence_quote?: string | null }>;
  identifiers?: Record<string, string | null>;
  signal_events?: string[];
  score_breakdown?: Record<string, number>;
  raw_fact: string;
  fit_rule_passed: string;
  source_url: string | null;
  confidence_status: 'verified' | 'partial' | 'not_verified';
  record_status: 'active' | 'acquired' | 'closed' | 'out_of_fit';
  priority_score: number;
  last_checked_at: string;
  updated_at?: string;
}

export interface EntityWeeklyDelta {
  account_id: string;
  parent_company: string;
  domain: string | null;
  location: string;
  change_type: string;
  raw_fact: string;
  why_it_matters: string;
  source_url: string | null;
  detected_on: string;
}

export interface CanonicalSyncEvent {
  cursor_id: number;
  event_id: string;
  run_id: string | null;
  external_account_id: string | null;
  event_type:
    | 'account.created'
    | 'account.updated'
    | 'account.disqualified'
    | 'signal.detected'
    | 'sync.weekly_digest';
  idempotency_key: string;
  payload: Record<string, unknown>;
  changed_fields: Record<string, unknown>;
  created_at: string;
}

export interface SyncRunRecord {
  id: string;
  tenant_id: string;
  vertical: string;
  run_mode: 'initial_build' | 'weekly_sync' | 'manual_replay' | 'dry_run';
  status: 'running' | 'qa_failed' | 'completed' | 'partial_delivery_failure' | 'failed';
  qa_passed: boolean;
  accounts_total: number;
  accounts_created: number;
  accounts_updated: number;
  accounts_disqualified: number;
  signals_detected: number;
  artifacts: Record<string, unknown>;
  signed_artifacts: Record<string, string>;
  summary_markdown: string | null;
  started_at: string;
  completed_at: string | null;
}

export interface AccountQueryFilters {
  vertical?: string | null;
  state?: string | null;
  domain?: string | null;
  recordStatus?: string | null;
  query?: string | null;
  minScore?: number;
  since?: string | null;
  updatedSince?: string | null;
  cursor?: string | null;
  offset?: number;
  limit?: number;
  maxLimit?: number;
}

export interface AccountsPageResult {
  source: DataSource;
  accounts: EntityAccountRecord[];
  total: number;
  offset: number;
  limit: number;
  next_offset: number | null;
  next_cursor: string | null;
  has_more: boolean;
}

export interface EnrichAccountInput {
  domain?: string | null;
  company_name?: string | null;
  npi?: string | null;
  usdot?: string | null;
  ein?: string | null;
}

export type EnrichMatchType = 'domain' | 'registry_id' | 'company_name' | 'none';

/**
 * Flat Clay-ready single-account enrichment payload (strictly zero personal PII).
 */
export interface FlatEnrichAccountResult {
  matched: boolean;
  match_type: EnrichMatchType;
  credits_charged: number;
  source: DataSource;
  account_id: string | null;
  parent_company: string | null;
  domain: string | null;
  vertical: string | null;
  hq_city: string | null;
  hq_state: string | null;
  operating_states: string[];
  location_count: number | null;
  team_page_url: string | null;
  target_buyer_titles: string[];
  raw_fact: string | null;
  fit_rule_passed: string | null;
  source_url: string | null;
  confidence_status: 'verified' | 'partial' | 'not_verified' | null;
  record_status: 'active' | 'acquired' | 'closed' | 'out_of_fit' | null;
  priority_score: number | null;
  signal_events?: string[];
  score_breakdown?: Record<string, number>;
  last_checked_at: string | null;
  custom_fit_fields: Record<string, string | number | boolean | null>;
  custom_fit_evidence?: Record<string, { value?: unknown; proof_url?: string | null; evidence_quote?: string | null }>;
}

/**
 * Normalizes a raw website URL or domain into a bare lowercase hostname.
 * Strips https://, http://, www., path/query/hash, ports, and trailing dots/slashes.
 */
export function normalizeDomain(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@') || /\s/.test(trimmed)) return null;
  return normalizeRootDomain(trimmed);
}

export interface SyncChangesFilters {
  since?: string | null;
  afterCursor?: number | null;
  eventType?: string | null;
  runId?: string | null;
  state?: string | null;
  limit?: number;
}

export interface SyncChangesPageResult {
  source: DataSource;
  events: CanonicalSyncEvent[];
  next_cursor: string | null;
  has_more: boolean;
  cursor_direction: 'asc' | 'desc';
}

interface AccountCursorPayload {
  s: number;
  id: string;
}

const VALID_RECORD_STATUSES = new Set(['active', 'acquired', 'closed', 'out_of_fit']);
const VALID_EVENT_TYPES = new Set([
  'account.created',
  'account.updated',
  'account.disqualified',
  'signal.detected',
  'sync.weekly_digest',
]);

const BASE_ACCOUNT_SELECT =
  'external_account_id, vertical, parent_company, domain, hq_city, hq_state, operating_states, location_count, team_page_url, target_buyer_titles, custom_fit_fields, raw_fact, fit_rule_passed, source_url, confidence_status, record_status, priority_score, last_checked_at, updated_at';

const IDENTIFIERS_ACCOUNT_SELECT = `${BASE_ACCOUNT_SELECT}, identifiers`;
const FULL_ACCOUNT_SELECT = `${IDENTIFIERS_ACCOUNT_SELECT}, signal_events, score_breakdown, custom_fit_evidence`;

const SANDBOX_PREVIEW_MAX_RECORDS = 10;
const MAX_LIVE_OFFSET = 5000;
const US_STATE_RE = /^[A-Z]{2}$/;
const REGISTRY_PATTERNS = {
  npi: /^\d{10}$/,
  usdot: /^\d{4,10}$/,
  ein: /^\d{2}-?\d{7}$/,
} as const;

/**
 * Strips PostgREST filter syntax delimiters so user search input never breaks `.or()`.
 */
export function sanitizePostgrestToken(input: string): string {
  return input
    .replace(/[%*,()"'\\;{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Escapes single-character Postgres ILIKE wildcards (`_`) after PostgREST sanitization.
 */
function escapeIlikeToken(token: string): string {
  return token.replace(/_/g, '\\_');
}

/**
 * Validates that a tenant-scoped sync event payload stays within the key's state & vertical scopes.
 */
export function isSyncEventWithinTenantScope(
  tenant: TenantContext,
  payload: Record<string, unknown> | null | undefined,
): boolean {
  const p = payload && typeof payload === 'object' ? payload : {};
  const nestedAccount =
    p.account && typeof p.account === 'object' ? (p.account as Record<string, unknown>) : {};

  const stateRaw =
    typeof p.hq_state === 'string'
      ? p.hq_state
      : typeof nestedAccount.hq_state === 'string'
        ? nestedAccount.hq_state
        : null;
  const verticalRaw =
    typeof p.vertical === 'string'
      ? p.vertical
      : typeof nestedAccount.vertical === 'string'
        ? nestedAccount.vertical
        : null;

  const opStatesRaw = Array.isArray(p.operating_states)
    ? p.operating_states
    : Array.isArray(nestedAccount.operating_states)
      ? nestedAccount.operating_states
      : [];
  const opStates = opStatesRaw
    .map((s) => String(s || '').trim().toUpperCase())
    .filter((s) => US_STATE_RE.test(s));

  if (!tenant.allowedStates.includes('ALL') && tenant.allowedStates.length > 0) {
    const hqMatches = Boolean(stateRaw && isStateAllowed(tenant, stateRaw));
    const opMatches = opStates.some((st) => isStateAllowed(tenant, st));
    if (!hqMatches && !opMatches) return false;
  }
  if (!tenant.allowedVerticals.includes('ALL') && tenant.allowedVerticals.length > 0) {
    if (!verticalRaw || !isVerticalAllowed(tenant, verticalRaw)) return false;
  }
  return true;
}

/**
 * Returns a fixed, deterministic preview slice (at most 10 records total across the entire API)
 * BEFORE any caller filter, lookup, or pagination runs. Prevents scraping the underlying seed catalog.
 */
function getSandboxPreviewSignals(tenant: TenantContext): CanonicalSignalDelta[] {
  const scoped = getAllCanonicalVaultSignals()
    .filter(
      (s) =>
        isVerticalAllowed(tenant, s.vertical_engine) &&
        (isStateAllowed(tenant, s.facility.state) || isStateAllowed(tenant, s.entity.hq_state)),
    )
    .sort((a, b) => {
      if (b.urgency.urgency_score !== a.urgency.urgency_score) {
        return b.urgency.urgency_score - a.urgency.urgency_score;
      }
      return a.id.localeCompare(b.id);
    });

  if (scoped.length <= SANDBOX_PREVIEW_MAX_RECORDS) {
    return scoped;
  }

  // Round-robin pick across verticals so preview callers see diverse samples while strictly capped at 10 total.
  const buckets = new Map<string, CanonicalSignalDelta[]>();
  for (const sig of scoped) {
    const list = buckets.get(sig.vertical_engine) || [];
    list.push(sig);
    buckets.set(sig.vertical_engine, list);
  }

  const selected: CanonicalSignalDelta[] = [];
  const queues = Array.from(buckets.values());
  let idx = 0;
  while (selected.length < SANDBOX_PREVIEW_MAX_RECORDS && queues.some((q) => idx < q.length)) {
    for (const q of queues) {
      if (selected.length >= SANDBOX_PREVIEW_MAX_RECORDS) break;
      if (idx < q.length) selected.push(q[idx]);
    }
    idx += 1;
  }

  return selected;
}

function quotePostgrestValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function encodeAccountCursor(score: number, accountId: string): string {
  return Buffer.from(JSON.stringify({ s: score, id: accountId }), 'utf8').toString('base64url');
}

export function decodeAccountCursor(cursor: string | null | undefined): AccountCursorPayload | null {
  if (!cursor || typeof cursor !== 'string') return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor.trim(), 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    if (
      typeof parsed.s === 'number' &&
      Number.isFinite(parsed.s) &&
      typeof parsed.id === 'string' &&
      parsed.id.length > 0 &&
      parsed.id.length <= 256
    ) {
      return { s: parsed.s, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export function computeEtag(value: unknown): string {
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  const hash = crypto.createHash('sha256').update(raw, 'utf8').digest('hex').slice(0, 24);
  return `W/"${hash}"`;
}

export function isEtagMatch(ifNoneMatchHeader: string | null, etag: string): boolean {
  if (!ifNoneMatchHeader) return false;
  const normalizedTarget = etag.replace(/^W\//, '').replace(/^"|"$/g, '');
  return ifNoneMatchHeader
    .split(',')
    .map((part) => part.trim())
    .some((candidate) => {
      if (candidate === '*') return true;
      const normalizedCandidate = candidate.replace(/^W\//, '').replace(/^"|"$/g, '');
      return normalizedCandidate === normalizedTarget;
    });
}

function defaultTitlesForVertical(vertical: string): string[] {
  const v = vertical.toUpperCase();
  if (v.includes('HEALTH') || v.includes('CLINIC')) {
    return ['Practice Administrator', 'Director of Operations', 'Managing Partner'];
  }
  if (v.includes('FLEET') || v.includes('TRUCK') || v.includes('OSHA')) {
    return ['Director of Fleet Operations', 'Safety Director', 'VP of Operations'];
  }
  if (v.includes('K12') || v.includes('SCHOOL') || v.includes('EDU')) {
    return ['Director of Human Resources', 'Assistant Superintendent', 'Chief Talent Officer'];
  }
  return ['Director of Operations', 'Chief Estimator', 'Owner / Managing Principal'];
}

export function scrubPersonalPiiText(text: string): string {
  return text
    .replace(/\s*Verified Authorized Official:[^.]*\./gi, '')
    .replace(/\s*Authorized Official:[^.]*\./gi, '')
    .replace(/\s*Verified Officer:[^.]*\./gi, '')
    .replace(/\s*Company Officer:[^.]*\./gi, '')
    .replace(/\s*Contact:[^.]*\./gi, '')
    .replace(/\s*\([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\)/gi, '')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[corporate-domain-only]')
    .replace(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[^\s,;)]+/gi, '')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '')
    .replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function canonicalToEntityRecord(s: CanonicalSignalDelta): EntityAccountRecord {
  const domain = normalizeRootDomain(s.entity.primary_domain) || null;
  const state = s.facility.state || s.entity.hq_state || null;

  const identifiers: Record<string, string | null> = {};
  if (s.entity.ein) identifiers.ein = s.entity.ein;
  if (s.entity.npi) identifiers.npi = s.entity.npi;
  if (s.entity.usdot_number) identifiers.usdot = s.entity.usdot_number;
  if (s.entity.uei) identifiers.uei = s.entity.uei;

  return {
    account_id: s.id,
    vertical: s.vertical_engine,
    parent_company: s.entity.canonical_name,
    domain,
    hq_city: s.facility.city || null,
    hq_state: state,
    operating_states: state ? [state] : [],
    location_count: 1,
    enrichment_ready: {
      domain,
      team_page_url: domain ? `https://${domain}/about` : null,
      target_buyer_titles: defaultTitlesForVertical(s.vertical_engine),
    },
    custom_fit_fields: {
      source_registry: s.provenance.source_system,
      signal_category: s.signal_category,
      employee_band_estimate: s.entity.employee_count_exact ?? 'not_verified',
      active_status: 'active',
    },
    ...(Object.keys(identifiers).length > 0 ? { identifiers } : {}),
    raw_fact: scrubPersonalPiiText(s.signal_title),
    fit_rule_passed: scrubPersonalPiiText(s.signal_summary),
    source_url: s.provenance.source_url || null,
    confidence_status: s.provenance.source_url ? 'verified' : 'partial',
    record_status: 'active',
    priority_score: s.urgency.urgency_score,
    last_checked_at: s.provenance.extract_date,
    updated_at: s.provenance.extract_date,
  };
}

function mapDbRowToAccount(row: Record<string, unknown>): EntityAccountRecord {
  const rawIdentifiers =
    row.identifiers && typeof row.identifiers === 'object' && !Array.isArray(row.identifiers)
      ? (row.identifiers as Record<string, string | null>)
      : undefined;
  const rawSignals = Array.isArray(row.signal_events)
    ? row.signal_events.map(String).filter(Boolean)
    : undefined;
  const rawScoreBreakdown =
    row.score_breakdown && typeof row.score_breakdown === 'object' && !Array.isArray(row.score_breakdown)
      ? (row.score_breakdown as Record<string, number>)
      : undefined;
  const rawEvidence =
    row.custom_fit_evidence &&
    typeof row.custom_fit_evidence === 'object' &&
    !Array.isArray(row.custom_fit_evidence)
      ? (row.custom_fit_evidence as Record<
          string,
          { value?: unknown; proof_url?: string | null; evidence_quote?: string | null }
        >)
      : undefined;

  return {
    account_id: String(row.external_account_id),
    vertical: String(row.vertical),
    parent_company: String(row.parent_company),
    domain: row.domain ? String(row.domain) : null,
    hq_city: row.hq_city ? String(row.hq_city) : null,
    hq_state: row.hq_state ? String(row.hq_state) : null,
    operating_states: Array.isArray(row.operating_states)
      ? row.operating_states.map(String)
      : [],
    location_count: Number(row.location_count || 1),
    enrichment_ready: {
      domain: row.domain ? String(row.domain) : null,
      team_page_url: row.team_page_url ? String(row.team_page_url) : null,
      target_buyer_titles: Array.isArray(row.target_buyer_titles)
        ? row.target_buyer_titles.map(String)
        : [],
    },
    custom_fit_fields:
      (row.custom_fit_fields as Record<string, string | number | boolean | null>) || {},
    ...(rawEvidence && Object.keys(rawEvidence).length > 0
      ? { custom_fit_evidence: rawEvidence }
      : {}),
    ...(rawIdentifiers && Object.keys(rawIdentifiers).length > 0
      ? { identifiers: rawIdentifiers }
      : {}),
    ...(rawSignals && rawSignals.length > 0 ? { signal_events: rawSignals } : {}),
    ...(rawScoreBreakdown && Object.keys(rawScoreBreakdown).length > 0
      ? { score_breakdown: rawScoreBreakdown }
      : {}),
    raw_fact: String(row.raw_fact || ''),
    fit_rule_passed: String(row.fit_rule_passed || ''),
    source_url: row.source_url ? String(row.source_url) : null,
    confidence_status:
      row.confidence_status === 'partial' || row.confidence_status === 'not_verified'
        ? row.confidence_status
        : 'verified',
    record_status:
      row.record_status === 'acquired' ||
      row.record_status === 'closed' ||
      row.record_status === 'out_of_fit'
        ? row.record_status
        : 'active',
    priority_score: Number(row.priority_score ?? 75),
    last_checked_at: String(row.last_checked_at),
    ...(row.updated_at ? { updated_at: String(row.updated_at) } : {}),
  };
}

function isMissingColumnOrTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyTenantStateScope(dbQuery: any, tenant: TenantContext) {
  if (tenant.allowedStates.includes('ALL') || tenant.allowedStates.length === 0) {
    return dbQuery;
  }
  const safeAllowedStates = tenant.allowedStates
    .map((s) => s.trim().toUpperCase())
    .filter((s) => US_STATE_RE.test(s));
  if (safeAllowedStates.length === 0) return dbQuery;
  return dbQuery.or(
    `hq_state.in.(${safeAllowedStates.join(',')}),operating_states.ov.{${safeAllowedStates.join(',')}}`,
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyAccountSqlFilters(dbQuery: any, tenant: TenantContext, filters: AccountQueryFilters) {
  let q = applyTenantStateScope(dbQuery.eq('tenant_id', tenant.tenantId), tenant);
  if (!tenant.allowedVerticals.includes('ALL') && tenant.allowedVerticals.length > 0) {
    q = q.in('vertical', tenant.allowedVerticals);
  }

  if (filters.state && filters.state !== 'ALL') {
    const upperState = filters.state.trim().toUpperCase();
    if (US_STATE_RE.test(upperState)) {
      q = q.or(`hq_state.eq.${upperState},operating_states.cs.{${upperState}}`);
    }
  }
  if (filters.vertical && filters.vertical !== 'ALL') {
    const safeVertical = escapeIlikeToken(sanitizePostgrestToken(filters.vertical));
    if (safeVertical) {
      q = q.ilike('vertical', `%${safeVertical}%`);
    }
  }
  if (filters.domain) {
    const normalized = normalizeRootDomain(filters.domain) || sanitizePostgrestToken(filters.domain);
    if (normalized) {
      q = q.ilike('domain', escapeIlikeToken(normalized));
    }
  }
  if (filters.recordStatus && filters.recordStatus !== 'ALL') {
    const status = filters.recordStatus.trim().toLowerCase();
    if (VALID_RECORD_STATUSES.has(status)) {
      q = q.eq('record_status', status);
    }
  }
  if (typeof filters.minScore === 'number' && Number.isFinite(filters.minScore) && filters.minScore > 0) {
    q = q.gte('priority_score', filters.minScore);
  }
  if (filters.since) {
    q = q.gte('last_checked_at', filters.since);
  }
  if (filters.updatedSince) {
    q = q.gte('updated_at', filters.updatedSince);
  }
  if (filters.query) {
    const safeQ = escapeIlikeToken(sanitizePostgrestToken(filters.query));
    if (safeQ) {
      q = q.or(
        `parent_company.ilike.%${safeQ}%,domain.ilike.%${safeQ}%,hq_city.ilike.%${safeQ}%,hq_state.ilike.%${safeQ}%,raw_fact.ilike.%${safeQ}%,fit_rule_passed.ilike.%${safeQ}%`,
      );
    }
  }

  const decodedCursor = decodeAccountCursor(filters.cursor);
  if (decodedCursor) {
    const quotedId = quotePostgrestValue(decodedCursor.id);
    q = q.or(
      `priority_score.lt.${decodedCursor.s},and(priority_score.eq.${decodedCursor.s},external_account_id.gt.${quotedId})`,
    );
  }

  return q;
}

function getFilteredSandboxAccounts(
  tenant: TenantContext,
  filters: AccountQueryFilters,
): EntityAccountRecord[] {
  const normalizedDomain = filters.domain ? normalizeRootDomain(filters.domain) : null;

  const records = getSandboxPreviewSignals(tenant)
    .map(canonicalToEntityRecord)
    .filter(
      (r) =>
        !filters.vertical ||
        filters.vertical === 'ALL' ||
        r.vertical.toUpperCase().includes(filters.vertical.toUpperCase()),
    )
    .filter((r) => {
      if (!filters.state || filters.state === 'ALL') return true;
      const targetState = filters.state.trim().toUpperCase();
      return (
        r.hq_state?.toUpperCase() === targetState ||
        (Array.isArray(r.operating_states) &&
          r.operating_states.some((st) => st.toUpperCase() === targetState))
      );
    })
    .filter((r) => !normalizedDomain || r.domain === normalizedDomain)
    .filter(
      (r) =>
        !filters.recordStatus ||
        filters.recordStatus === 'ALL' ||
        r.record_status === filters.recordStatus.toLowerCase(),
    )
    .filter((r) => !filters.minScore || r.priority_score >= filters.minScore)
    .filter((r) => !filters.since || r.last_checked_at >= filters.since)
    .filter((r) => !filters.updatedSince || (r.updated_at || r.last_checked_at) >= filters.updatedSince)
    .filter((r) => {
      if (!filters.query) return true;
      const needle = filters.query.toLowerCase();
      const hay = [
        r.parent_company,
        r.domain,
        r.hq_city,
        r.hq_state,
        r.raw_fact,
        r.fit_rule_passed,
        r.vertical,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(needle);
    });

  // Sort deterministically to match SQL ordering: priority_score DESC, account_id ASC
  records.sort((a, b) => {
    if (b.priority_score !== a.priority_score) return b.priority_score - a.priority_score;
    return a.account_id.localeCompare(b.account_id);
  });

  return records.slice(0, SANDBOX_PREVIEW_MAX_RECORDS);
}

/**
 * Fetches scoped entity accounts with SQL pushdown filters, keyset cursor pagination,
 * and exact offset pagination (`total`, `offset`, `limit`, `next_offset`, `has_more`).
 * Live authenticated tenants NEVER silently fall back to sandbox_catalog.
 */
export async function fetchTenantAccounts(
  tenant: TenantContext,
  filters: AccountQueryFilters = {},
): Promise<AccountsPageResult> {
  const maxAllowed = tenant.isSandbox
    ? SANDBOX_PREVIEW_MAX_RECORDS
    : Math.min(filters.maxLimit ?? 250, 250);
  const requested = Number.isFinite(filters.limit)
    ? Number(filters.limit)
    : tenant.isSandbox
      ? SANDBOX_PREVIEW_MAX_RECORDS
      : 25;
  const cap = Math.max(1, Math.min(Math.floor(requested), maxAllowed));
  const useOffset =
    !tenant.isSandbox &&
    !filters.cursor &&
    typeof filters.offset === 'number' &&
    Number.isFinite(filters.offset) &&
    filters.offset >= 0;
  const offset = useOffset ? Math.min(MAX_LIVE_OFFSET, Math.floor(filters.offset as number)) : 0;

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        source: 'supabase_live',
        accounts: [],
        total: 0,
        offset,
        limit: cap,
        next_offset: null,
        next_cursor: null,
        has_more: false,
      };
    }

    const runQuery = async (selectCols: string) => {
      const baseQuery = admin.from('client_accounts').select(selectCols, { count: 'exact' });
      const ordered = applyAccountSqlFilters(baseQuery, tenant, filters)
        .order('priority_score', { ascending: false })
        .order('external_account_id', { ascending: true });

      return useOffset
        ? ordered.range(offset, offset + cap - 1)
        : ordered.limit(cap + 1);
    };

    let { data, error, count } = await runQuery(FULL_ACCOUNT_SELECT);
    if (error && isMissingColumnOrTableError(error)) {
      const retryId = await runQuery(IDENTIFIERS_ACCOUNT_SELECT);
      data = retryId.data;
      error = retryId.error;
      count = retryId.count;
      if (error && isMissingColumnOrTableError(error)) {
        const retry = await runQuery(BASE_ACCOUNT_SELECT);
        data = retry.data;
        error = retry.error;
        count = retry.count;
      }
    }

    if (error || !Array.isArray(data) || data.length === 0) {
      return {
        source: 'supabase_live',
        accounts: [],
        total: typeof count === 'number' ? count : 0,
        offset,
        limit: cap,
        next_offset: null,
        next_cursor: null,
        has_more: false,
      };
    }

    const total = typeof count === 'number' ? count : data.length;
    const hasMore = useOffset ? offset + data.length < total : data.length > cap;
    const sliced = data
      .slice(0, cap)
      .map((row) => mapDbRowToAccount(row as unknown as Record<string, unknown>));
    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last ? encodeAccountCursor(last.priority_score, last.account_id) : null;
    const nextOffset = hasMore ? offset + sliced.length : null;

    return {
      source: 'supabase_live',
      accounts: sliced,
      total,
      offset,
      limit: cap,
      next_offset: nextOffset,
      next_cursor: nextCursor,
      has_more: hasMore,
    };
  }

  // Sandbox preview catalog (strictly capped at 10 fixed preview accounts, non-paginatable)
  const sandboxFiltered = getFilteredSandboxAccounts(tenant, {
    ...filters,
    cursor: null,
    offset: 0,
  });
  const sliced = sandboxFiltered.slice(0, cap);

  return {
    source: 'sandbox_catalog',
    accounts: sliced,
    total: sandboxFiltered.length,
    offset: 0,
    limit: cap,
    next_offset: null,
    next_cursor: null,
    has_more: false,
  };
}

/**
 * Paginates across keyset pages to build a complete CSV export (up to 5,000 rows for live tenants, 10 for sandbox).
 */
export async function fetchTenantAccountsForCsv(
  tenant: TenantContext,
  filters: AccountQueryFilters = {},
): Promise<{ source: DataSource; accounts: EntityAccountRecord[]; truncated: boolean }> {
  const maxRows = tenant.isSandbox
    ? 10
    : Math.max(1, Math.min(Math.floor(filters.limit ?? 5000), 5000));

  if (tenant.isSandbox) {
    const page = await fetchTenantAccounts(tenant, { ...filters, limit: maxRows });
    return { source: page.source, accounts: page.accounts, truncated: page.has_more };
  }

  const collected: EntityAccountRecord[] = [];
  let cursor = filters.cursor || null;
  let truncated = false;
  let pageGuard = 0;

  while (collected.length < maxRows && pageGuard < 25) {
    pageGuard += 1;
    const remaining = maxRows - collected.length;
    const pageSize = Math.min(250, remaining);
    const page = await fetchTenantAccounts(tenant, {
      ...filters,
      cursor,
      limit: pageSize,
      maxLimit: 250,
    });

    collected.push(...page.accounts);
    if (!page.has_more || !page.next_cursor || page.accounts.length === 0) {
      truncated = false;
      break;
    }

    cursor = page.next_cursor;
    if (collected.length >= maxRows) {
      truncated = true;
      break;
    }
  }

  return { source: 'supabase_live', accounts: collected, truncated };
}

/**
 * Counts matching accounts for a tenant without loading full rows.
 */
export async function countTenantAccounts(
  tenant: TenantContext,
  filters: AccountQueryFilters = {},
): Promise<{ source: DataSource; count: number }> {
  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) return { source: 'supabase_live', count: 0 };

    const baseQuery = admin
      .from('client_accounts')
      .select('external_account_id', { count: 'exact', head: true });
    const filtered = applyAccountSqlFilters(baseQuery, tenant, { ...filters, cursor: null });
    const { count, error } = await filtered;
    return {
      source: 'supabase_live',
      count: !error && typeof count === 'number' ? count : 0,
    };
  }

  const rows = getFilteredSandboxAccounts(tenant, { ...filters, cursor: null });
  return { source: 'sandbox_catalog', count: Math.min(rows.length, 10) };
}

export interface ExactLookupParams {
  domain?: string | null;
  externalAccountId?: string | null;
  ein?: string | null;
  npi?: string | null;
  usdot?: string | null;
}

/**
 * Exact O(1) indexed lookup by external_account_id, normalized root domain, EIN, NPI, or USDOT.
 */
export async function lookupTenantAccount(
  tenant: TenantContext,
  params: ExactLookupParams,
): Promise<{ source: DataSource; found: boolean; account: EntityAccountRecord | null }> {
  const externalId = params.externalAccountId?.trim() || null;
  const normalizedDomain = normalizeRootDomain(params.domain);
  const ein = params.ein?.trim() || null;
  const npi = params.npi?.trim() || null;
  const usdot = params.usdot?.trim() || null;

  if (!externalId && !normalizedDomain && !ein && !npi && !usdot) {
    return {
      source: tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
      found: false,
      account: null,
    };
  }

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return { source: 'supabase_live', found: false, account: null };
    }

    const queryBy = async (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      applyPredicate: (q: any) => any,
      selectCols = FULL_ACCOUNT_SELECT,
    ): Promise<EntityAccountRecord | null> => {
      let base = applyTenantStateScope(
        admin
          .from('client_accounts')
          .select(selectCols)
          .eq('tenant_id', tenant.tenantId),
        tenant,
      );
      if (!tenant.allowedVerticals.includes('ALL') && tenant.allowedVerticals.length > 0) {
        base = base.in('vertical', tenant.allowedVerticals);
      }

      const { data, error } = await applyPredicate(base).limit(1).maybeSingle();
      if (error && isMissingColumnOrTableError(error)) {
        if (selectCols === FULL_ACCOUNT_SELECT) {
          return queryBy(applyPredicate, IDENTIFIERS_ACCOUNT_SELECT);
        }
        if (selectCols === IDENTIFIERS_ACCOUNT_SELECT) {
          return queryBy(applyPredicate, BASE_ACCOUNT_SELECT);
        }
      }
      if (error || !data) return null;
      return mapDbRowToAccount(data as unknown as Record<string, unknown>);
    };

    let matched: EntityAccountRecord | null = null;
    if (externalId) {
      matched = await queryBy((q) => q.eq('external_account_id', externalId));
    }
    if (!matched && normalizedDomain) {
      matched = await queryBy((q) => q.ilike('domain', normalizedDomain));
    }
    if (!matched && ein) {
      matched = await queryBy((q) => q.contains('identifiers', { ein }));
    }
    if (!matched && npi) {
      matched = await queryBy((q) => q.contains('identifiers', { npi }));
    }
    if (!matched && usdot) {
      matched = await queryBy((q) => q.contains('identifiers', { usdot }));
    }

    return { source: 'supabase_live', found: Boolean(matched), account: matched };
  }

  // Sandbox lookup (strictly bounded to the 10-record preview slice)
  const signals = getSandboxPreviewSignals(tenant);

  const matchSignal = signals.find((s) => {
    if (externalId && s.id.toLowerCase() === externalId.toLowerCase()) return true;
    if (normalizedDomain && normalizeRootDomain(s.entity.primary_domain) === normalizedDomain) {
      return true;
    }
    if (ein && s.entity.ein && s.entity.ein.replace(/\D/g, '') === ein.replace(/\D/g, '')) {
      return true;
    }
    if (npi && s.entity.npi && s.entity.npi === npi) return true;
    if (usdot && s.entity.usdot_number && s.entity.usdot_number === usdot) return true;
    return false;
  });

  const account = matchSignal ? canonicalToEntityRecord(matchSignal) : null;
  return { source: 'sandbox_catalog', found: Boolean(account), account };
}

/**
 * Batch exact lookup for up to 100 normalized domains in a single SQL `.in('domain', ...)` call.
 */
export async function batchLookupTenantAccounts(
  tenant: TenantContext,
  rawDomains: string[],
): Promise<{
  source: DataSource;
  matched: Record<string, EntityAccountRecord>;
  unmatched: string[];
  invalid_inputs: string[];
  total_requested: number;
  total_matched: number;
}> {
  const uniqueNormalized: string[] = [];
  const seen = new Set<string>();
  const invalidInputs: string[] = [];

  for (const raw of rawDomains.slice(0, 100)) {
    const normalized = normalizeRootDomain(raw);
    if (!normalized) {
      if (typeof raw === 'string' && raw.trim()) invalidInputs.push(raw.trim());
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      uniqueNormalized.push(normalized);
    }
  }

  const matched: Record<string, EntityAccountRecord> = {};

  if (uniqueNormalized.length === 0) {
    return {
      source: tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
      matched,
      unmatched: [],
      invalid_inputs: invalidInputs,
      total_requested: rawDomains.length,
      total_matched: 0,
    };
  }

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        source: 'supabase_live',
        matched,
        unmatched: uniqueNormalized,
        invalid_inputs: invalidInputs,
        total_requested: uniqueNormalized.length,
        total_matched: 0,
      };
    }

    const runBatch = async (selectCols: string) => {
      let q = applyTenantStateScope(
        admin
          .from('client_accounts')
          .select(selectCols)
          .eq('tenant_id', tenant.tenantId)
          .in('domain', uniqueNormalized),
        tenant,
      );
      if (!tenant.allowedVerticals.includes('ALL') && tenant.allowedVerticals.length > 0) {
        q = q.in('vertical', tenant.allowedVerticals);
      }

      return q;
    };

    let { data, error } = await runBatch(FULL_ACCOUNT_SELECT);
    if (error && isMissingColumnOrTableError(error)) {
      const retryId = await runBatch(IDENTIFIERS_ACCOUNT_SELECT);
      data = retryId.data;
      error = retryId.error;
      if (error && isMissingColumnOrTableError(error)) {
        const retry = await runBatch(BASE_ACCOUNT_SELECT);
        data = retry.data;
        error = retry.error;
      }
    }

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const account = mapDbRowToAccount(row as unknown as Record<string, unknown>);
        const key = normalizeRootDomain(account.domain);
        if (key && !matched[key]) {
          matched[key] = account;
        }
      }
    }

    const unmatched = uniqueNormalized.filter((d) => !matched[d]);
    return {
      source: 'supabase_live',
      matched,
      unmatched,
      invalid_inputs: invalidInputs,
      total_requested: uniqueNormalized.length,
      total_matched: Object.keys(matched).length,
    };
  }

  // Sandbox catalog batch lookup (strictly bounded to the 10-record preview slice)
  const catalog = getSandboxPreviewSignals(tenant).map(canonicalToEntityRecord);

  const byDomain = new Map<string, EntityAccountRecord>();
  for (const record of catalog) {
    const key = normalizeRootDomain(record.domain);
    if (key && !byDomain.has(key)) byDomain.set(key, record);
  }

  for (const domain of uniqueNormalized) {
    const hit = byDomain.get(domain);
    if (hit) matched[domain] = hit;
  }

  const unmatched = uniqueNormalized.filter((d) => !matched[d]);
  return {
    source: 'sandbox_catalog',
    matched,
    unmatched,
    invalid_inputs: invalidInputs,
    total_requested: uniqueNormalized.length,
    total_matched: Object.keys(matched).length,
  };
}

function mapLegacyChangeTypeToEventType(
  changeType: string,
): CanonicalSyncEvent['event_type'] {
  const c = changeType.toLowerCase();
  if (c === 'new_account') return 'account.created';
  if (c === 'closed' || c === 'out_of_fit' || c === 'disqualified') return 'account.disqualified';
  if (c === 'updated') return 'account.updated';
  return 'signal.detected';
}

/**
 * Fetches one account dossier + last 20 canonical sync_events (or weekly deltas) for that account.
 */
export async function fetchTenantAccountById(
  tenant: TenantContext,
  accountId: string,
): Promise<{
  source: DataSource;
  found: boolean;
  account: EntityAccountRecord | null;
  recent_events: CanonicalSyncEvent[];
}> {
  const lookup = await lookupTenantAccount(tenant, { externalAccountId: accountId });
  if (!lookup.found || !lookup.account) {
    return {
      source: lookup.source,
      found: false,
      account: null,
      recent_events: [],
    };
  }

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        source: 'supabase_live',
        found: true,
        account: lookup.account,
        recent_events: [],
      };
    }

    const { data: eventRows, error: eventErr } = await admin
      .from('sync_events')
      .select(
        'cursor_id, event_id, run_id, external_account_id, event_type, idempotency_key, payload, changed_fields, created_at',
      )
      .eq('tenant_id', tenant.tenantId)
      .eq('external_account_id', lookup.account.account_id)
      .order('cursor_id', { ascending: false })
      .limit(20);

    if (!eventErr && Array.isArray(eventRows) && eventRows.length > 0) {
      return {
        source: 'supabase_live',
        found: true,
        account: lookup.account,
        recent_events: eventRows.map((row) => ({
          cursor_id: Number(row.cursor_id),
          event_id: String(row.event_id),
          run_id: row.run_id ? String(row.run_id) : null,
          external_account_id: row.external_account_id ? String(row.external_account_id) : null,
          event_type: VALID_EVENT_TYPES.has(String(row.event_type))
            ? (String(row.event_type) as CanonicalSyncEvent['event_type'])
            : 'signal.detected',
          idempotency_key: String(row.idempotency_key),
          payload: (row.payload as Record<string, unknown>) || {},
          changed_fields: (row.changed_fields as Record<string, unknown>) || {},
          created_at: String(row.created_at),
        })),
      };
    }

    // Graceful fallback to client_weekly_deltas for live tenants when sync_events has no rows yet
    const { data: deltaRows, error: deltaErr } = await admin
      .from('client_weekly_deltas')
      .select(
        'id, run_id, external_account_id, parent_company, domain, hq_city, hq_state, change_type, raw_fact, why_it_matters, source_url, detected_on, idempotency_key, created_at',
      )
      .eq('tenant_id', tenant.tenantId)
      .eq('external_account_id', lookup.account.account_id)
      .order('detected_on', { ascending: false })
      .limit(20);

    if (!deltaErr && Array.isArray(deltaRows) && deltaRows.length > 0) {
      return {
        source: 'supabase_live',
        found: true,
        account: lookup.account,
        recent_events: deltaRows.map((row, idx) => ({
          cursor_id: deltaRows.length - idx,
          event_id: String(row.id),
          run_id: row.run_id ? String(row.run_id) : null,
          external_account_id: String(row.external_account_id),
          event_type: mapLegacyChangeTypeToEventType(String(row.change_type)),
          idempotency_key: String(
            row.idempotency_key || `${row.external_account_id}:${row.detected_on}:${row.change_type}`,
          ),
          payload: {
            account_id: String(row.external_account_id),
            parent_company: String(row.parent_company),
            domain: row.domain ? String(row.domain) : null,
            hq_city: row.hq_city ? String(row.hq_city) : null,
            hq_state: row.hq_state ? String(row.hq_state) : null,
            change_type: String(row.change_type),
            raw_fact: String(row.raw_fact),
            fit_rule_passed: String(row.why_it_matters),
            source_url: row.source_url ? String(row.source_url) : null,
            detected_on: String(row.detected_on),
          },
          changed_fields: { change_type: String(row.change_type) },
          created_at: String(row.created_at || row.detected_on),
        })),
      };
    }

    return {
      source: 'supabase_live',
      found: true,
      account: lookup.account,
      recent_events: [],
    };
  }

  // Sandbox single recent event
  const a = lookup.account;
  return {
    source: 'sandbox_catalog',
    found: true,
    account: a,
    recent_events: [
      {
        cursor_id: 1001,
        event_id: `evt_sandbox_${a.account_id}`,
        run_id: 'run_sandbox_latest',
        external_account_id: a.account_id,
        event_type: 'signal.detected',
        idempotency_key: `sandbox:${a.account_id}:${a.last_checked_at}`,
        payload: a as unknown as Record<string, unknown>,
        changed_fields: {
          signal_category: a.custom_fit_fields.signal_category ?? 'updated',
        },
        created_at: a.last_checked_at,
      },
    ],
  };
}

/**
 * Fetches cursor-paginated Monday sync changes from `sync_events`, with graceful live fallback
 * to `client_weekly_deltas` when `sync_events` is absent or empty.
 * Live tenants NEVER fall back to `sandbox_catalog`.
 */
export async function fetchTenantSyncChanges(
  tenant: TenantContext,
  filters: SyncChangesFilters = {},
): Promise<SyncChangesPageResult> {
  const maxCap = tenant.isSandbox ? 10 : 250;
  const requested = Number.isFinite(filters.limit)
    ? Number(filters.limit)
    : tenant.isSandbox
      ? 10
      : 50;
  const cap = Math.max(1, Math.min(Math.floor(requested), maxCap));
  const useIncrementalAsc =
    typeof filters.afterCursor === 'number' &&
    Number.isFinite(filters.afterCursor) &&
    filters.afterCursor >= 0;
  const direction: 'asc' | 'desc' = useIncrementalAsc ? 'asc' : 'desc';

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        source: 'supabase_live',
        events: [],
        next_cursor: useIncrementalAsc ? String(filters.afterCursor) : null,
        has_more: false,
        cursor_direction: direction,
      };
    }

    let q = admin
      .from('sync_events')
      .select(
        'cursor_id, event_id, run_id, external_account_id, event_type, idempotency_key, payload, changed_fields, created_at',
      )
      .eq('tenant_id', tenant.tenantId)
      .order('cursor_id', { ascending: useIncrementalAsc })
      .limit(cap + 1);

    if (useIncrementalAsc) {
      q = q.gt('cursor_id', filters.afterCursor as number);
    }
    if (filters.since) {
      q = q.gte('created_at', filters.since);
    }
    if (filters.eventType && VALID_EVENT_TYPES.has(filters.eventType.trim())) {
      q = q.eq('event_type', filters.eventType.trim());
    }
    if (filters.runId && filters.runId.trim()) {
      q = q.eq('run_id', filters.runId.trim());
    }
    if (filters.state && filters.state !== 'ALL') {
      const st = filters.state.trim().toUpperCase();
      if (US_STATE_RE.test(st)) {
        q = q.or(`payload->>hq_state.eq.${st},payload->account->>hq_state.eq.${st}`);
      }
    }

    const { data, error } = await q;

    if (!error && Array.isArray(data) && data.length > 0) {
      const hasMore = data.length > cap;
      const events: CanonicalSyncEvent[] = data
        .slice(0, cap)
        .filter((row) =>
          isSyncEventWithinTenantScope(tenant, (row.payload as Record<string, unknown>) || {}),
        )
        .map((row) => ({
          cursor_id: Number(row.cursor_id),
          event_id: String(row.event_id),
          run_id: row.run_id ? String(row.run_id) : null,
          external_account_id: row.external_account_id ? String(row.external_account_id) : null,
          event_type: VALID_EVENT_TYPES.has(String(row.event_type))
            ? (String(row.event_type) as CanonicalSyncEvent['event_type'])
            : 'signal.detected',
          idempotency_key: String(row.idempotency_key),
          payload: (row.payload as Record<string, unknown>) || {},
          changed_fields: (row.changed_fields as Record<string, unknown>) || {},
          created_at: String(row.created_at),
        }));

      const lastRow = data.slice(0, cap)[Math.min(data.length, cap) - 1];
      const nextCursor = useIncrementalAsc
        ? String(lastRow.cursor_id)
        : String(data[0].cursor_id);

      return {
        source: 'supabase_live',
        events,
        next_cursor: nextCursor,
        has_more: hasMore,
        cursor_direction: direction,
      };
    }

    // Fallback to client_weekly_deltas if sync_events table doesn't exist yet OR has 0 rows (when not already polling past high-water mark)
    const shouldTryLegacyDeltas =
      isMissingColumnOrTableError(error) ||
      (!error && (!Array.isArray(data) || data.length === 0) && (!useIncrementalAsc || filters.afterCursor === 0));

    if (shouldTryLegacyDeltas) {
      let dq = admin
        .from('client_weekly_deltas')
        .select(
          'id, external_account_id, parent_company, domain, hq_city, hq_state, change_type, raw_fact, why_it_matters, source_url, detected_on, created_at',
        )
        .eq('tenant_id', tenant.tenantId)
        .order('detected_on', { ascending: useIncrementalAsc })
        .limit(cap + 1);

      if (!tenant.allowedStates.includes('ALL') && tenant.allowedStates.length > 0) {
        dq = dq.in('hq_state', tenant.allowedStates);
      }
      if (filters.state && filters.state !== 'ALL') {
        const st = filters.state.trim().toUpperCase();
        if (US_STATE_RE.test(st)) {
          dq = dq.eq('hq_state', st);
        }
      }
      if (filters.since) {
        dq = dq.gte('detected_on', filters.since.slice(0, 10));
      }

      const { data: legacyData, error: legacyErr } = await dq;
      if (!legacyErr && Array.isArray(legacyData) && legacyData.length > 0) {
        const mappedAll: CanonicalSyncEvent[] = legacyData
          .map((row, idx) => {
            const eventType = mapLegacyChangeTypeToEventType(String(row.change_type));
            return {
              cursor_id: idx + 1,
              event_id: String(row.id),
              run_id: null,
              external_account_id: String(row.external_account_id),
              event_type: eventType,
              idempotency_key: `delta:${row.external_account_id}:${row.detected_on}:${row.change_type}`,
              payload: {
                account_id: String(row.external_account_id),
                parent_company: String(row.parent_company),
                domain: row.domain ? String(row.domain) : null,
                hq_city: row.hq_city ? String(row.hq_city) : null,
                hq_state: row.hq_state ? String(row.hq_state) : null,
                change_type: String(row.change_type),
                raw_fact: String(row.raw_fact),
                fit_rule_passed: String(row.why_it_matters),
                source_url: row.source_url ? String(row.source_url) : null,
                detected_on: String(row.detected_on),
              },
              changed_fields: { change_type: String(row.change_type) },
              created_at: String(row.created_at || row.detected_on),
            };
          })
          .filter((ev) => !filters.eventType || ev.event_type === filters.eventType.trim())
          .filter((ev) => !useIncrementalAsc || ev.cursor_id > (filters.afterCursor as number));

        const hasMore = mappedAll.length > cap;
        const sliced = mappedAll.slice(0, cap);
        const nextCursor =
          sliced.length > 0
            ? String(useIncrementalAsc ? sliced[sliced.length - 1].cursor_id : sliced[0].cursor_id)
            : useIncrementalAsc
              ? String(filters.afterCursor)
              : null;

        return {
          source: 'supabase_live',
          events: sliced,
          next_cursor: nextCursor,
          has_more: hasMore,
          cursor_direction: direction,
        };
      }
    }

    return {
      source: 'supabase_live',
      events: [],
      next_cursor: useIncrementalAsc ? String(filters.afterCursor) : null,
      has_more: false,
      cursor_direction: direction,
    };
  }

  // Sandbox synthetic Monday change feed (ONLY when tenant.isSandbox === true)
  const sandboxAccounts = getFilteredSandboxAccounts(tenant, {
    state: filters.state,
    since: filters.since,
  }).slice(0, 10);

  let sandboxEvents: CanonicalSyncEvent[] = sandboxAccounts.map((a, idx) => ({
    cursor_id: 1001 + idx,
    event_id: `evt_sandbox_${a.account_id}`,
    run_id: 'run_sandbox_latest',
    external_account_id: a.account_id,
    event_type: idx % 3 === 0 ? 'account.created' : 'signal.detected',
    idempotency_key: `sandbox:${a.account_id}:${a.last_checked_at}`,
    payload: a as unknown as Record<string, unknown>,
    changed_fields: {
      signal_category: a.custom_fit_fields.signal_category ?? 'updated',
    },
    created_at: a.last_checked_at,
  }));

  if (filters.eventType) {
    sandboxEvents = sandboxEvents.filter((ev) => ev.event_type === filters.eventType?.trim());
  }
  if (useIncrementalAsc) {
    sandboxEvents = sandboxEvents.filter((ev) => ev.cursor_id > (filters.afterCursor as number));
  } else {
    sandboxEvents = [...sandboxEvents].reverse();
  }

  const hasMore = sandboxEvents.length > cap;
  const sliced = sandboxEvents.slice(0, cap);
  const nextCursor =
    sliced.length > 0
      ? String(useIncrementalAsc ? sliced[sliced.length - 1].cursor_id : sliced[0].cursor_id)
      : useIncrementalAsc
        ? String(filters.afterCursor)
        : null;

  return {
    source: 'sandbox_catalog',
    events: sliced,
    next_cursor: nextCursor,
    has_more: hasMore,
    cursor_direction: direction,
  };
}

/**
 * Fetches recent Monday sync runs and signs any private Supabase Storage artifact paths (7-day TTL).
 */
export async function fetchTenantSyncRuns(
  tenant: TenantContext,
  limit = 10,
): Promise<{ source: DataSource; runs: SyncRunRecord[] }> {
  const safeLimit = Number.isFinite(limit) ? Math.floor(limit) : 10;
  const cap = tenant.isSandbox
    ? Math.max(1, Math.min(safeLimit, 5))
    : Math.max(1, Math.min(safeLimit, 50));

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return { source: 'supabase_live', runs: [] };
    }

    let runQuery = admin
      .from('sync_runs')
      .select(
        'id, tenant_id, vertical, run_mode, status, qa_passed, accounts_total, accounts_created, accounts_updated, accounts_disqualified, signals_detected, artifacts, summary_markdown, started_at, completed_at',
      )
      .eq('tenant_id', tenant.tenantId)
      .order('started_at', { ascending: false })
      .limit(cap);

    if (!tenant.allowedVerticals.includes('ALL') && tenant.allowedVerticals.length > 0) {
      runQuery = runQuery.in('vertical', tenant.allowedVerticals);
    }

    const { data, error } = await runQuery;

    if (error || !Array.isArray(data) || data.length === 0) {
      return { source: 'supabase_live', runs: [] };
    }

    // Withhold full-workspace signed Storage CSVs when the API key is restricted to a state/vertical sub-slice
    const isFullWorkspaceScope =
      tenant.allowedStates.includes('ALL') && tenant.allowedVerticals.includes('ALL');
    const tenantPrefix = `${tenant.tenantId}/`;
    const SIGNED_URL_TTL_SECONDS = 604800; // 7 days
    const runs: SyncRunRecord[] = await Promise.all(
      data.map(async (row) => {
        const artifacts =
          row.artifacts && typeof row.artifacts === 'object' && !Array.isArray(row.artifacts)
            ? (row.artifacts as Record<string, unknown>)
            : {};

        const signedArtifacts: Record<string, string> = {};
        const artifactPaths: Array<[string, string]> = [];
        if (isFullWorkspaceScope) {
          // Support both flat `{ accounts_csv: 'tenant/run/accounts.csv' }` and
          // nested `{ bucket: 'client-deliverables', files: { accounts_csv: { path: '...' } } }`
          const nestedFiles =
            artifacts.files && typeof artifacts.files === 'object' && !Array.isArray(artifacts.files)
              ? (artifacts.files as Record<string, unknown>)
              : null;

          if (nestedFiles) {
            for (const [key, entry] of Object.entries(nestedFiles)) {
              if (typeof entry === 'string' && entry.trim()) {
                artifactPaths.push([key, entry.trim()]);
              } else if (
                entry &&
                typeof entry === 'object' &&
                !Array.isArray(entry) &&
                typeof (entry as Record<string, unknown>).path === 'string'
              ) {
                const p = String((entry as Record<string, unknown>).path).trim();
                if (p) artifactPaths.push([key, p]);
              }
            }
          }

          for (const [key, value] of Object.entries(artifacts)) {
            if (key === 'bucket' || key === 'prefix' || key === 'files') continue;
            if (typeof value === 'string' && value.trim()) {
              artifactPaths.push([key, value.trim()]);
            } else if (
              value &&
              typeof value === 'object' &&
              !Array.isArray(value) &&
              typeof (value as Record<string, unknown>).path === 'string'
            ) {
              const p = String((value as Record<string, unknown>).path).trim();
              if (p) artifactPaths.push([key, p]);
            }
          }
        }

        const storageBucket = 'client-deliverables';

        await Promise.all(
          artifactPaths.map(async ([key, trimmed]) => {
            if (trimmed.startsWith('https://')) {
              signedArtifacts[key] = trimmed;
              return;
            }
            if (trimmed.startsWith('http://')) {
              return;
            }
            const normalizedPath = trimmed.replace(/^\/+/, '');
            // Strictly enforce tenant-scoped Storage path and prevent `..` path traversal
            if (
              !normalizedPath.startsWith(tenantPrefix) ||
              normalizedPath.includes('..') ||
              normalizedPath.includes('\\') ||
              /[\x00-\x1f]/.test(normalizedPath)
            ) {
              return;
            }
            try {
              const { data: signed, error: signErr } = await admin.storage
                .from(storageBucket)
                .createSignedUrl(normalizedPath, SIGNED_URL_TTL_SECONDS);
              if (!signErr && signed?.signedUrl) {
                signedArtifacts[key] = signed.signedUrl;
              }
            } catch {
              // Non-fatal if storage bucket or file is missing locally
            }
          }),
        );

        return {
          id: String(row.id),
          tenant_id: String(row.tenant_id),
          vertical: String(row.vertical || 'CUSTOM_VERTICAL'),
          run_mode: (row.run_mode as SyncRunRecord['run_mode']) || 'weekly_sync',
          status: (row.status as SyncRunRecord['status']) || 'completed',
          qa_passed: Boolean(row.qa_passed),
          accounts_total: Number(row.accounts_total || 0),
          accounts_created: Number(row.accounts_created || 0),
          accounts_updated: Number(row.accounts_updated || 0),
          accounts_disqualified: Number(row.accounts_disqualified || 0),
          signals_detected: Number(row.signals_detected || 0),
          artifacts,
          signed_artifacts: signedArtifacts,
          summary_markdown: row.summary_markdown ? String(row.summary_markdown) : null,
          started_at: String(row.started_at),
          completed_at: row.completed_at ? String(row.completed_at) : null,
        };
      }),
    );

    return { source: 'supabase_live', runs };
  }

  // Sandbox sample run
  const sampleCount = getFilteredSandboxAccounts(tenant, {}).slice(0, 10).length;
  const nowIso = new Date().toISOString();
  return {
    source: 'sandbox_catalog',
    runs: [
      {
        id: 'run_sandbox_latest',
        tenant_id: tenant.tenantId,
        vertical: 'SANDBOX_PREVIEW',
        run_mode: 'weekly_sync',
        status: 'completed',
        qa_passed: true,
        accounts_total: sampleCount,
        accounts_created: Math.min(3, sampleCount),
        accounts_updated: Math.max(0, sampleCount - 3),
        accounts_disqualified: 0,
        signals_detected: sampleCount,
        artifacts: {},
        signed_artifacts: {},
        summary_markdown:
          'Sandbox preview run. Connect a live client API key to access your private Monday sync runs and 7-day signed CSV downloads.',
        started_at: nowIso,
        completed_at: nowIso,
      },
    ],
  };
}

/**
 * Legacy helper maintained for backwards compatibility.
 * Live authenticated tenants NEVER fall back to sandbox_catalog.
 */
export async function fetchTenantWeeklyDeltas(
  tenant: TenantContext,
  filters: { state?: string | null; since?: string | null; limit?: number } = {},
): Promise<{ source: DataSource; changes: EntityWeeklyDelta[] }> {
  const cap = tenant.isSandbox
    ? Math.min(filters.limit ?? 10, 10)
    : Math.min(filters.limit ?? 25, 100);

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return { source: 'supabase_live', changes: [] };
    }

    let q = admin
      .from('client_weekly_deltas')
      .select(
        'external_account_id, parent_company, domain, hq_city, hq_state, change_type, raw_fact, why_it_matters, source_url, detected_on',
      )
      .eq('tenant_id', tenant.tenantId)
      .order('detected_on', { ascending: false })
      .limit(cap);

    if (!tenant.allowedStates.includes('ALL') && tenant.allowedStates.length > 0) {
      q = q.in('hq_state', tenant.allowedStates);
    }
    if (filters.state && filters.state !== 'ALL') {
      const st = filters.state.trim().toUpperCase();
      if (US_STATE_RE.test(st)) {
        q = q.eq('hq_state', st);
      }
    }
    if (filters.since) {
      q = q.gte('detected_on', filters.since);
    }

    const { data, error } = await q;
    if (error || !Array.isArray(data) || data.length === 0) {
      return { source: 'supabase_live', changes: [] };
    }

    return {
      source: 'supabase_live',
      changes: data.map((row) => ({
        account_id: String(row.external_account_id),
        parent_company: String(row.parent_company),
        domain: row.domain ? String(row.domain) : null,
        location: [row.hq_city, row.hq_state].filter(Boolean).join(', ') || 'U.S.',
        change_type: String(row.change_type),
        raw_fact: String(row.raw_fact),
        why_it_matters: String(row.why_it_matters),
        source_url: row.source_url ? String(row.source_url) : null,
        detected_on: String(row.detected_on),
      })),
    };
  }

  const { accounts } = await fetchTenantAccounts(tenant, {
    state: filters.state,
    since: filters.since,
    limit: cap,
  });

  return {
    source: 'sandbox_catalog',
    changes: accounts.map((a) => ({
      account_id: a.account_id,
      parent_company: a.parent_company,
      domain: a.domain,
      location: [a.hq_city, a.hq_state].filter(Boolean).join(', ') || 'U.S.',
      change_type: String(a.custom_fit_fields.signal_category || 'updated'),
      raw_fact: a.raw_fact,
      why_it_matters: a.fit_rule_passed,
      source_url: a.source_url,
      detected_on: a.last_checked_at,
    })),
  };
}

/**
 * RFC-4180 CSV cell escaping with OWASP spreadsheet formula-injection defense (CWE-1236).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const neutralized = /^[\s\t\r]*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function toAccountsCsv(rows: EntityAccountRecord[]): string {
  const headers = [
    'account_id',
    'parent_company',
    'domain',
    'hq_city',
    'hq_state',
    'operating_states',
    'location_count',
    'vertical',
    'record_status',
    'priority_score',
    'raw_fact',
    'fit_rule_passed',
    'source_url',
    'confidence_status',
    'last_checked_at',
    'team_page_url',
    'target_buyer_titles',
    'custom_fit_fields_json',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.account_id,
        r.parent_company,
        r.domain,
        r.hq_city,
        r.hq_state,
        r.operating_states.join(' | '),
        r.location_count,
        r.vertical,
        r.record_status,
        r.priority_score,
        r.raw_fact,
        r.fit_rule_passed,
        r.source_url,
        r.confidence_status,
        r.last_checked_at,
        r.enrichment_ready.team_page_url,
        r.enrichment_ready.target_buyer_titles.join(' | '),
        JSON.stringify(r.custom_fit_fields),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}

export function toSyncChangesCsv(events: CanonicalSyncEvent[]): string {
  const headers = [
    'cursor_id',
    'event_id',
    'event_type',
    'run_id',
    'external_account_id',
    'parent_company',
    'domain',
    'hq_state',
    'raw_fact',
    'fit_rule_passed',
    'source_url',
    'changed_fields_json',
    'created_at',
  ];

  const lines = [headers.join(',')];
  for (const ev of events) {
    const p = ev.payload || {};
    lines.push(
      [
        ev.cursor_id,
        ev.event_id,
        ev.event_type,
        ev.run_id,
        ev.external_account_id ?? p.account_id ?? '',
        p.parent_company ?? '',
        p.domain ?? '',
        p.hq_state ?? '',
        p.raw_fact ?? '',
        p.fit_rule_passed ?? p.why_it_matters ?? '',
        p.source_url ?? '',
        JSON.stringify(ev.changed_fields || {}),
        ev.created_at,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}


function normalizeRegistryToken(
  key: keyof typeof REGISTRY_PATTERNS,
  raw?: string | null,
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[^0-9-]/g, '');
  if (!REGISTRY_PATTERNS[key].test(cleaned)) return null;
  return cleaned;
}

function entityToFlatEnrichResult(
  record: EntityAccountRecord,
  matchType: Exclude<EnrichMatchType, 'none'>,
  source: DataSource,
): FlatEnrichAccountResult {
  return {
    matched: true,
    match_type: matchType,
    credits_charged: 1,
    source,
    account_id: record.account_id,
    parent_company: record.parent_company,
    domain: record.domain,
    vertical: record.vertical,
    hq_city: record.hq_city,
    hq_state: record.hq_state,
    operating_states: record.operating_states,
    location_count: record.location_count,
    team_page_url: record.enrichment_ready.team_page_url,
    target_buyer_titles: record.enrichment_ready.target_buyer_titles,
    raw_fact: record.raw_fact,
    fit_rule_passed: record.fit_rule_passed,
    source_url: record.source_url,
    confidence_status: record.confidence_status,
    record_status: record.record_status,
    priority_score: record.priority_score,
    ...(record.signal_events && record.signal_events.length > 0
      ? { signal_events: record.signal_events }
      : {}),
    ...(record.score_breakdown ? { score_breakdown: record.score_breakdown } : {}),
    last_checked_at: record.last_checked_at,
    custom_fit_fields: record.custom_fit_fields,
    ...(record.custom_fit_evidence && Object.keys(record.custom_fit_evidence).length > 0
      ? { custom_fit_evidence: record.custom_fit_evidence }
      : {}),
  };
}

function emptyFlatEnrichResult(source: DataSource): FlatEnrichAccountResult {
  return {
    matched: false,
    match_type: 'none',
    credits_charged: 0,
    source,
    account_id: null,
    parent_company: null,
    domain: null,
    vertical: null,
    hq_city: null,
    hq_state: null,
    operating_states: [],
    location_count: null,
    team_page_url: null,
    target_buyer_titles: [],
    raw_fact: null,
    fit_rule_passed: null,
    source_url: null,
    confidence_status: null,
    record_status: null,
    priority_score: null,
    last_checked_at: null,
    custom_fit_fields: {},
  };
}

/**
 * Clay-ready single-account entity lookup (strictly zero personal PII).
 * Match priority:
 *   1. Normalized `domain` (hits Postgres `idx_client_accounts_domain`)
 *   2. Registry ID (`npi` / `usdot` / `ein`) in `external_account_id`, `identifiers`, `custom_fit_fields`, or `raw_fact`
 *   3. Exact then partial case-insensitive `parent_company` via `company_name`
 * Live authenticated tenants never silently fall back to `sandbox_catalog`.
 */
export async function enrichAccountEntity(
  tenant: TenantContext,
  input: EnrichAccountInput,
): Promise<FlatEnrichAccountResult> {
  const normDomain = normalizeDomain(input.domain);
  const cleanNpi = normalizeRegistryToken('npi', input.npi);
  const cleanUsdot = normalizeRegistryToken('usdot', input.usdot);
  const cleanEin = normalizeRegistryToken('ein', input.ein);
  const cleanCompany = input.company_name ? sanitizePostgrestToken(input.company_name) : '';

  const registryEntries: Array<{ key: 'npi' | 'usdot' | 'ein'; value: string }> = [];
  if (cleanNpi) registryEntries.push({ key: 'npi', value: cleanNpi });
  if (cleanUsdot) registryEntries.push({ key: 'usdot', value: cleanUsdot });
  if (cleanEin) registryEntries.push({ key: 'ein', value: cleanEin });

  if (!normDomain && registryEntries.length === 0 && !cleanCompany) {
    return emptyFlatEnrichResult(tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live');
  }

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return emptyFlatEnrichResult('supabase_live');
    }

    const queryOne = async (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      applyPredicate: (q: any) => any,
      selectCols = FULL_ACCOUNT_SELECT,
    ): Promise<EntityAccountRecord | null> => {
      let base = applyTenantStateScope(
        admin
          .from('client_accounts')
          .select(selectCols)
          .eq('tenant_id', tenant.tenantId),
        tenant,
      );
      if (!tenant.allowedVerticals.includes('ALL') && tenant.allowedVerticals.length > 0) {
        base = base.in('vertical', tenant.allowedVerticals);
      }

      const { data, error } = await applyPredicate(base)
        .order('priority_score', { ascending: false })
        .limit(1);

      if (error && isMissingColumnOrTableError(error)) {
        if (selectCols === FULL_ACCOUNT_SELECT) {
          return queryOne(applyPredicate, IDENTIFIERS_ACCOUNT_SELECT);
        }
        if (selectCols === IDENTIFIERS_ACCOUNT_SELECT) {
          return queryOne(applyPredicate, BASE_ACCOUNT_SELECT);
        }
      }
      if (error || !Array.isArray(data) || data.length === 0) return null;
      return mapDbRowToAccount(data[0] as unknown as Record<string, unknown>);
    };

    // 1. Normalized domain (hits idx_client_accounts_domain first)
    if (normDomain) {
      const exactDomain = await queryOne((q) => q.eq('domain', normDomain));
      if (exactDomain) {
        return entityToFlatEnrichResult(exactDomain, 'domain', 'supabase_live');
      }
      const ilikeDomain = await queryOne((q) => q.ilike('domain', normDomain));
      if (ilikeDomain) {
        return entityToFlatEnrichResult(ilikeDomain, 'domain', 'supabase_live');
      }
    }

    // 2. Registry ID (npi / usdot / ein)
    for (const entry of registryEntries) {
      const safeId = sanitizePostgrestToken(entry.value);
      if (!safeId) continue;

      const byIdentifiers = await queryOne((q) =>
        q.contains('identifiers', { [entry.key]: safeId }),
      );
      if (byIdentifiers) {
        return entityToFlatEnrichResult(byIdentifiers, 'registry_id', 'supabase_live');
      }

      const byExtId = await queryOne((q) =>
        q.ilike('external_account_id', `%${escapeIlikeToken(safeId)}%`),
      );
      if (byExtId) {
        return entityToFlatEnrichResult(byExtId, 'registry_id', 'supabase_live');
      }

      const fitCandidates: Array<Record<string, string>> =
        entry.key === 'usdot'
          ? [{ usdot: safeId }, { usdot_number: safeId }]
          : [{ [entry.key]: safeId }];

      for (const candidate of fitCandidates) {
        const byCustomFit = await queryOne((q) => q.contains('custom_fit_fields', candidate));
        if (byCustomFit) {
          return entityToFlatEnrichResult(byCustomFit, 'registry_id', 'supabase_live');
        }
      }
    }

    // 3. Company name (exact case-insensitive, then partial)
    if (cleanCompany) {
      const escapedCompany = escapeIlikeToken(cleanCompany);
      const exactName = await queryOne((q) => q.ilike('parent_company', escapedCompany));
      if (exactName) {
        return entityToFlatEnrichResult(exactName, 'company_name', 'supabase_live');
      }
      const partialName = await queryOne((q) => q.ilike('parent_company', `%${escapedCompany}%`));
      if (partialName) {
        return entityToFlatEnrichResult(partialName, 'company_name', 'supabase_live');
      }
    }

    return emptyFlatEnrichResult('supabase_live');
  }

  // Sandbox catalog lookup (strictly bounded to the 10-record preview slice; zero personal PII)
  const sandboxSignals = getSandboxPreviewSignals(tenant);

  // 1. Domain match
  if (normDomain) {
    const byDomain = sandboxSignals.find(
      (s) => normalizeDomain(s.entity.primary_domain) === normDomain,
    );
    if (byDomain) {
      return entityToFlatEnrichResult(
        canonicalToEntityRecord(byDomain),
        'domain',
        'sandbox_catalog',
      );
    }
  }

  // 2. Registry ID match
  for (const entry of registryEntries) {
    const targetDigits = entry.value.replace(/\D/g, '');
    const targetLower = entry.value.toLowerCase();

    const byRegistry = sandboxSignals.find((s) => {
      const entityField =
        entry.key === 'npi'
          ? s.entity.npi
          : entry.key === 'usdot'
            ? s.entity.usdot_number
            : s.entity.ein;

      if (entityField) {
        const fieldLower = entityField.toLowerCase();
        const fieldDigits = entityField.replace(/\D/g, '');
        if (fieldLower === targetLower || (targetDigits && fieldDigits === targetDigits)) {
          return true;
        }
      }

      return (
        s.id.toLowerCase().includes(targetLower) ||
        s.filing.external_filing_id.toLowerCase().includes(targetLower)
      );
    });

    if (byRegistry) {
      return entityToFlatEnrichResult(
        canonicalToEntityRecord(byRegistry),
        'registry_id',
        'sandbox_catalog',
      );
    }
  }

  // 3. Company name match (exact first, then partial)
  if (cleanCompany) {
    const needle = cleanCompany.toLowerCase();
    const exactMatch = sandboxSignals.find(
      (s) =>
        s.entity.canonical_name.toLowerCase() === needle ||
        (Array.isArray(s.entity.dba_names) &&
          s.entity.dba_names.some((dba) => dba.toLowerCase() === needle)),
    );
    if (exactMatch) {
      return entityToFlatEnrichResult(
        canonicalToEntityRecord(exactMatch),
        'company_name',
        'sandbox_catalog',
      );
    }

    const partialMatch = sandboxSignals.find(
      (s) =>
        s.entity.canonical_name.toLowerCase().includes(needle) ||
        (Array.isArray(s.entity.dba_names) &&
          s.entity.dba_names.some((dba) => dba.toLowerCase().includes(needle))),
    );
    if (partialMatch) {
      return entityToFlatEnrichResult(
        canonicalToEntityRecord(partialMatch),
        'company_name',
        'sandbox_catalog',
      );
    }
  }

  return emptyFlatEnrichResult('sandbox_catalog');
}

/**
 * Direct full-database lookup by Account ID, domain, or company name fragment.
 * Removes the legacy 50-row top-slice cap for MCP `get_account_dossier`.
 */
export async function getAccountByIdOrQuery(
  tenant: TenantContext,
  accountIdOrQuery: string,
): Promise<{ source: DataSource; account: EntityAccountRecord | null }> {
  const trimmed = accountIdOrQuery.trim();
  if (!trimmed) {
    return {
      source: tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
      account: null,
    };
  }

  const normDomain = normalizeDomain(trimmed);
  const safeToken = sanitizePostgrestToken(trimmed);

  // Fast exact indexed lookup by external_account_id or domain first
  const exactLookup = await lookupTenantAccount(tenant, {
    externalAccountId: trimmed,
    domain: normDomain,
  });
  if (exactLookup.found && exactLookup.account) {
    return { source: exactLookup.source, account: exactLookup.account };
  }

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (!admin || !safeToken) {
      return { source: 'supabase_live', account: null };
    }

    const escapedToken = escapeIlikeToken(safeToken);
    const runSearch = async (selectCols: string) => {
      let q = applyTenantStateScope(
        admin
          .from('client_accounts')
          .select(selectCols)
          .eq('tenant_id', tenant.tenantId)
          .or(
            `external_account_id.ilike.${escapedToken},parent_company.ilike.%${escapedToken}%,domain.ilike.%${escapedToken}%,raw_fact.ilike.%${escapedToken}%`,
          )
          .order('priority_score', { ascending: false })
          .limit(1),
        tenant,
      );
      if (!tenant.allowedVerticals.includes('ALL') && tenant.allowedVerticals.length > 0) {
        q = q.in('vertical', tenant.allowedVerticals);
      }

      return q;
    };

    let { data, error } = await runSearch(FULL_ACCOUNT_SELECT);
    if (error && isMissingColumnOrTableError(error)) {
      const retryId = await runSearch(IDENTIFIERS_ACCOUNT_SELECT);
      data = retryId.data;
      error = retryId.error;
      if (error && isMissingColumnOrTableError(error)) {
        const retry = await runSearch(BASE_ACCOUNT_SELECT);
        data = retry.data;
        error = retry.error;
      }
    }

    if (!error && Array.isArray(data) && data.length > 0) {
      return {
        source: 'supabase_live',
        account: mapDbRowToAccount(data[0] as unknown as Record<string, unknown>),
      };
    }
    return { source: 'supabase_live', account: null };
  }

  // Sandbox preview lookup (strictly bounded to the 10-record preview slice)
  const records = getSandboxPreviewSignals(tenant).map(canonicalToEntityRecord);

  const needle = trimmed.toLowerCase();
  const match =
    records.find((r) => r.account_id.toLowerCase() === needle) ||
    (normDomain ? records.find((r) => normalizeDomain(r.domain) === normDomain) : undefined) ||
    records.find((r) => r.parent_company.toLowerCase() === needle) ||
    records.find(
      (r) =>
        (r.domain && r.domain.toLowerCase().includes(needle)) ||
        r.parent_company.toLowerCase().includes(needle) ||
        r.raw_fact.toLowerCase().includes(needle),
    ) ||
    null;

  return { source: 'sandbox_catalog', account: match };
}
