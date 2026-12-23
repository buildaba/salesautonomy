-- =============================================================================
-- Sales Autonomy — P0/P1/P2 Delivery Readiness & Scale-Out Schema Migration
-- Migration: 20261206000000_readiness_p0_p1_p2_schema.sql
--
-- 1. Extends `public.client_accounts` with `signal_events`, `score_breakdown`,
--    `custom_fit_evidence`, `consecutive_misses`, `exclusion_reason`, and a GIN
--    index on `operating_states` for multi-state filtering.
-- 2. Extends `public.client_connect_tokens` with `connected_providers` for
--    multi-provider setup on a single link.
-- 3. Extends `public.delivery_attempts` with `batch_cursor_ids` so batch DLQ
--    replays recover every failed event instead of only the final cursor.
-- 4. Creates `public.diagnostic_briefs` for short opaque `/brief/<token>` links
--    with full account CSV export, 10-20 signals, 3 briefs, and CRM scorecard.
-- 5. Creates `public.entity_research_cache` for 30-day incremental web research
--    caching keyed by `(root_domain, columns_hash)`.
-- 6. Creates `public.sum_tenant_monthly_credits` RPC to sum exact monthly
--    credits without hitting PostgREST's 10,000-row scan cap.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Extend public.client_accounts
ALTER TABLE IF EXISTS public.client_accounts
  ADD COLUMN IF NOT EXISTS signal_events jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS score_breakdown jsonb,
  ADD COLUMN IF NOT EXISTS custom_fit_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS consecutive_misses integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS exclusion_reason text;

CREATE INDEX IF NOT EXISTS idx_client_accounts_operating_states_gin
  ON public.client_accounts USING gin (operating_states);

-- 2. Multi-provider support on client_connect_tokens
ALTER TABLE IF EXISTS public.client_connect_tokens
  ADD COLUMN IF NOT EXISTS connected_providers text[] NOT NULL DEFAULT '{}';

-- 3. Full batch cursor tracking on delivery_attempts for lossless DLQ replay
ALTER TABLE IF EXISTS public.delivery_attempts
  ADD COLUMN IF NOT EXISTS batch_cursor_ids bigint[];

-- 4. Short-token Executive Diagnostic Briefs table (zero personal PII)
CREATE TABLE IF NOT EXISTS public.diagnostic_briefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id text NOT NULL UNIQUE CHECK (
    length(token_id) >= 12 AND length(token_id) <= 80
  ),
  tenant_id text,
  client_name text NOT NULL,
  vertical text NOT NULL,
  diagnostic_tier text NOT NULL DEFAULT '2500' CHECK (diagnostic_tier IN ('999', '2500', 'pilot')),
  payload jsonb NOT NULL,
  full_accounts jsonb NOT NULL DEFAULT '[]'::jsonb,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diagnostic_briefs_expires
  ON public.diagnostic_briefs (expires_at DESC);

ALTER TABLE public.diagnostic_briefs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.diagnostic_briefs
  FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.diagnostic_briefs
  TO service_role;

DROP POLICY IF EXISTS diagnostic_briefs_service_role_only ON public.diagnostic_briefs;
CREATE POLICY diagnostic_briefs_service_role_only
  ON public.diagnostic_briefs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5. 30-day Incremental Entity Research Cache (zero personal PII)
CREATE TABLE IF NOT EXISTS public.entity_research_cache (
  root_domain text NOT NULL CHECK (
    root_domain = lower(trim(root_domain))
    AND position('.' in root_domain) > 1
  ),
  columns_hash text NOT NULL,
  content_sha256 text NOT NULL,
  final_url text,
  research_payload jsonb NOT NULL,
  discovered_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  tech_signatures jsonb NOT NULL DEFAULT '{}'::jsonb,
  checked_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  PRIMARY KEY (root_domain, columns_hash)
);

CREATE INDEX IF NOT EXISTS idx_entity_research_cache_expires
  ON public.entity_research_cache (expires_at);

ALTER TABLE public.entity_research_cache ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.entity_research_cache
  FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.entity_research_cache
  TO service_role;

DROP POLICY IF EXISTS entity_research_cache_service_role_only ON public.entity_research_cache;
CREATE POLICY entity_research_cache_service_role_only
  ON public.entity_research_cache
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 6. Exact SQL aggregation for monthly API credit usage (fixes 0-credit overcharge + 10k row cap)
-- Uses plpgsql + to_regclass guard + ::jsonb cast so migration succeeds cleanly on both
-- production Supabase (json or jsonb metadata) and fresh local Postgres resets.
CREATE OR REPLACE FUNCTION public.sum_tenant_monthly_credits(
  p_api_key_id uuid,
  p_customer_id uuid,
  p_month_start timestamptz
)
RETURNS bigint
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total bigint := 0;
BEGIN
  IF to_regclass('public.usage_logs') IS NULL THEN
    RETURN 0::bigint;
  END IF;

  EXECUTE $sql$
    SELECT COALESCE(
      SUM(
        CASE
          WHEN (COALESCE(metadata::jsonb, '{}'::jsonb) ? 'credits_charged')
            AND (COALESCE(metadata::jsonb, '{}'::jsonb)->>'credits_charged') ~ '^\d+(\.\d+)?$'
          THEN GREATEST(0, floor((COALESCE(metadata::jsonb, '{}'::jsonb)->>'credits_charged')::numeric))::bigint
          ELSE 1::bigint
        END
      ),
      0::bigint
    )
    FROM public.usage_logs
    WHERE created_at >= $3
      AND status_code < 400
      AND (
        ($1 IS NOT NULL AND api_key_id = $1)
        OR ($1 IS NULL AND $2 IS NOT NULL AND customer_id = $2)
      )
  $sql$
  INTO v_total
  USING p_api_key_id, p_customer_id, p_month_start;

  RETURN COALESCE(v_total, 0::bigint);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sum_tenant_monthly_credits(uuid, uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sum_tenant_monthly_credits(uuid, uuid, timestamptz)
  TO service_role;

NOTIFY pgrst, 'reload schema';
