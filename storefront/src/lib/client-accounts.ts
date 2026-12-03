import {
  getAllCanonicalVaultSignals,
  type CanonicalSignalDelta,
} from '../../services/compliance-engine';
import {
  getSupabaseAdmin,
  isStateAllowed,
  isVerticalAllowed,
  type TenantContext,
} from '@/lib/tenant-auth';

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
  raw_fact: string;
  fit_rule_passed: string;
  source_url: string | null;
  confidence_status: 'verified' | 'partial' | 'not_verified';
  record_status: 'active' | 'acquired' | 'closed' | 'out_of_fit';
  priority_score: number;
  last_checked_at: string;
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

function canonicalToEntityRecord(s: CanonicalSignalDelta): EntityAccountRecord {
  const domain = s.entity.primary_domain || null;
  const state = s.facility.state || s.entity.hq_state || null;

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
    raw_fact: s.signal_title,
    fit_rule_passed: s.signal_summary,
    source_url: s.provenance.source_url || null,
    confidence_status: s.provenance.source_url ? 'verified' : 'partial',
    record_status: 'active',
    priority_score: s.urgency.urgency_score,
    last_checked_at: s.provenance.extract_date,
  };
}

export interface AccountQueryFilters {
  vertical?: string | null;
  state?: string | null;
  query?: string | null;
  minScore?: number;
  since?: string | null;
  limit?: number;
}

/**
 * Fetches scoped entity accounts for a tenant:
 * 1. Queries live Supabase `client_accounts` for authenticated tenants first.
 * 2. Falls back cleanly to curated entity-only preview records for sandbox or unseeded tenants.
 */
export async function fetchTenantAccounts(
  tenant: TenantContext,
  filters: AccountQueryFilters = {},
): Promise<{ source: 'supabase_live' | 'sandbox_catalog'; accounts: EntityAccountRecord[] }> {
  const cap = tenant.isSandbox
    ? Math.min(filters.limit ?? 10, 10)
    : Math.min(filters.limit ?? 25, 100);

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (admin) {
      let dbQuery = admin
        .from('client_accounts')
        .select(
          'external_account_id, vertical, parent_company, domain, hq_city, hq_state, operating_states, location_count, team_page_url, target_buyer_titles, custom_fit_fields, raw_fact, fit_rule_passed, source_url, confidence_status, record_status, priority_score, last_checked_at',
        )
        .eq('tenant_id', tenant.tenantId)
        .order('priority_score', { ascending: false })
        .limit(cap);

      if (filters.state && filters.state !== 'ALL') {
        dbQuery = dbQuery.eq('hq_state', filters.state.toUpperCase());
      }
      if (filters.vertical) {
        dbQuery = dbQuery.ilike('vertical', `%${filters.vertical}%`);
      }
      if (typeof filters.minScore === 'number' && filters.minScore > 0) {
        dbQuery = dbQuery.gte('priority_score', filters.minScore);
      }
      if (filters.since) {
        dbQuery = dbQuery.gte('last_checked_at', filters.since);
      }

      const { data, error } = await dbQuery;
      if (!error && Array.isArray(data) && data.length > 0) {
        let rows: EntityAccountRecord[] = data.map((row) => ({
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
          priority_score: Number(row.priority_score || 75),
          last_checked_at: String(row.last_checked_at),
        }));

        if (filters.query) {
          const needle = filters.query.toLowerCase();
          rows = rows.filter((r) =>
            [
              r.parent_company,
              r.domain,
              r.hq_city,
              r.hq_state,
              r.raw_fact,
              r.fit_rule_passed,
              JSON.stringify(r.custom_fit_fields),
            ]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(needle),
          );
        }

        return { source: 'supabase_live', accounts: rows.slice(0, cap) };
      }
    }
  }

  // Curated entity-only fallback (strictly zero personal PII)
  const fallback = getAllCanonicalVaultSignals()
    .filter(
      (s) =>
        isVerticalAllowed(tenant, s.vertical_engine) &&
        (isStateAllowed(tenant, s.facility.state) || isStateAllowed(tenant, s.entity.hq_state)),
    )
    .map(canonicalToEntityRecord)
    .filter(
      (r) =>
        !filters.vertical || r.vertical.toUpperCase().includes(filters.vertical.toUpperCase()),
    )
    .filter(
      (r) =>
        !filters.state ||
        filters.state === 'ALL' ||
        r.hq_state?.toUpperCase() === filters.state.toUpperCase(),
    )
    .filter((r) => !filters.minScore || r.priority_score >= filters.minScore)
    .filter((r) => !filters.since || r.last_checked_at >= filters.since)
    .filter((r) => {
      if (!filters.query) return true;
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
      return hay.includes(filters.query.toLowerCase());
    })
    .slice(0, cap);

  return { source: 'sandbox_catalog', accounts: fallback };
}

export async function fetchTenantWeeklyDeltas(
  tenant: TenantContext,
  filters: { state?: string | null; since?: string | null; limit?: number } = {},
): Promise<{ source: 'supabase_live' | 'sandbox_catalog'; changes: EntityWeeklyDelta[] }> {
  const cap = tenant.isSandbox
    ? Math.min(filters.limit ?? 10, 10)
    : Math.min(filters.limit ?? 25, 100);

  if (tenant.authenticated && !tenant.isSandbox) {
    const admin = getSupabaseAdmin();
    if (admin) {
      let q = admin
        .from('client_weekly_deltas')
        .select(
          'external_account_id, parent_company, domain, hq_city, hq_state, change_type, raw_fact, why_it_matters, source_url, detected_on',
        )
        .eq('tenant_id', tenant.tenantId)
        .order('detected_on', { ascending: false })
        .limit(cap);

      if (filters.state && filters.state !== 'ALL') {
        q = q.eq('hq_state', filters.state.toUpperCase());
      }
      if (filters.since) {
        q = q.gte('detected_on', filters.since);
      }

      const { data, error } = await q;
      if (!error && Array.isArray(data) && data.length > 0) {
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
    }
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
