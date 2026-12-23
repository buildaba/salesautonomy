-- =============================================================================
-- Sales Autonomy — Closed-Won & Day-3 Attribution Warehouse + A/B Ledger
-- Migration: 20261224000000_closed_won_attribution_warehouse.sql
--
-- Joins Meta Ads daily spend + Perspective / Next.js funnel events + CRM calls/
-- closed-won deals so daily and weekly routines optimize on MER, Day-3 velocity,
-- and Cost-per-Qualified-Show—never vanity CPL.
--
-- Security: Strict service_role-only RLS on every table and view (zero anon or
-- authenticated public access). Stores hashed session IDs, zero raw PII.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Agency Client Registry (one row per active paid-acquisition client)
CREATE TABLE IF NOT EXISTS public.agency_clients (
  client_id text PRIMARY KEY CHECK (length(client_id) >= 2 AND length(client_id) <= 80),
  client_name text NOT NULL,
  vertical text NOT NULL DEFAULT 'b2b-services',
  funnel_stack text NOT NULL DEFAULT 'nextjs_owned'
    CHECK (funnel_stack IN ('perspective', 'nextjs_owned', 'hybrid')),
  meta_ad_account_id text,
  primary_funnel_url text,
  target_cpa_usd numeric(10, 2) NOT NULL DEFAULT 250.00,
  target_show_cost_usd numeric(10, 2) NOT NULL DEFAULT 320.00,
  target_mer numeric(6, 2) NOT NULL DEFAULT 4.00,
  monthly_retainer_usd numeric(10, 2),
  active_ab_test_id uuid,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('onboarding', 'active', 'paused', 'handover', 'archived')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agency_clients_vertical_status
  ON public.agency_clients (vertical, status);

-- 2. Meta Ads Daily Spend Ledger (ad-level granularity for exact MER joins)
CREATE TABLE IF NOT EXISTS public.meta_daily_spend (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id text NOT NULL REFERENCES public.agency_clients(client_id) ON DELETE CASCADE,
  spend_date date NOT NULL,
  campaign_id text NOT NULL,
  campaign_name text,
  adset_id text NOT NULL,
  adset_name text,
  ad_id text NOT NULL,
  ad_name text,
  angle_tag text,
  spend_usd numeric(12, 2) NOT NULL DEFAULT 0,
  impressions integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  meta_reported_leads integer NOT NULL DEFAULT 0,
  meta_reported_schedules integer NOT NULL DEFAULT 0,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, spend_date, ad_id)
);

CREATE INDEX IF NOT EXISTS idx_meta_daily_spend_client_date
  ON public.meta_daily_spend (client_id, spend_date DESC);

CREATE INDEX IF NOT EXISTS idx_meta_daily_spend_ad_id
  ON public.meta_daily_spend (client_id, ad_id);

-- 3. First-Party Funnel & Closed-Won Attribution Events (zero personal PII)
CREATE TABLE IF NOT EXISTS public.funnel_attribution_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id text NOT NULL,
  session_id text NOT NULL,
  event_type text NOT NULL CHECK (
    event_type IN (
      'landing_view',
      'quiz_step',
      'opt_in',
      'qualified_thank_you',
      'unqualified_console',
      'call_booked',
      'call_showed',
      'call_no_show',
      'closed_won',
      'closed_lost'
    )
  ),
  qualified boolean NOT NULL DEFAULT false,
  pixel_fired boolean NOT NULL DEFAULT false,
  campaign_id text,
  adset_id text,
  ad_id text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  deal_value_usd numeric(12, 2) NOT NULL DEFAULT 0,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  day3_cohort_date date GENERATED ALWAYS AS (((occurred_at AT TIME ZONE 'UTC')::date + 3)) STORED,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_funnel_attr_client_time
  ON public.funnel_attribution_events (client_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_funnel_attr_ad_event
  ON public.funnel_attribution_events (client_id, ad_id, event_type)
  WHERE ad_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_funnel_attr_session
  ON public.funnel_attribution_events (client_id, session_id);

-- 4. A/B Experiment Ledger (backed by agency-os/scripts/ab_decision.py)
CREATE TABLE IF NOT EXISTS public.ab_experiment_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id text NOT NULL REFERENCES public.agency_clients(client_id) ON DELETE CASCADE,
  vertical text NOT NULL,
  funnel_url text,
  step_tested text NOT NULL,
  hypothesis text NOT NULL,
  control_visitors integer NOT NULL DEFAULT 0,
  control_conversions integer NOT NULL DEFAULT 0,
  variant_visitors integer NOT NULL DEFAULT 0,
  variant_conversions integer NOT NULL DEFAULT 0,
  z_score numeric(8, 4),
  srm_p_value numeric(8, 6),
  chance_variant_better numeric(6, 4),
  verdict text NOT NULL DEFAULT 'running'
    CHECK (verdict IN ('running', 'ship_variant', 'keep_control', 'srm_invalid', 'inconclusive')),
  rolled_out_to_vertical boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_ab_runs_vertical_verdict
  ON public.ab_experiment_runs (vertical, verdict, decided_at DESC);

-- 5. Seed SalesAutonomy self-dogfood client row
INSERT INTO public.agency_clients (
  client_id,
  client_name,
  vertical,
  funnel_stack,
  primary_funnel_url,
  target_cpa_usd,
  target_show_cost_usd,
  target_mer,
  status
)
VALUES (
  'salesautonomy_self',
  'Sales Autonomy (Own Funnel)',
  'b2b-advisors',
  'nextjs_owned',
  'https://www.salesautonomy.com/start',
  250.00,
  325.00,
  5.00,
  'active'
)
ON CONFLICT (client_id) DO NOTHING;

-- 6. Strict service_role-only RLS & privilege lock across all new tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'agency_clients',
    'meta_daily_spend',
    'funnel_attribution_events',
    'ab_experiment_runs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated;', tbl);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_service_role_only', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      tbl || '_service_role_only',
      tbl
    );
  END LOOP;
END $$;

-- 7. Reporting Views (security_invoker = true, service_role only)
CREATE OR REPLACE VIEW public.v_client_ad_mer_daily
WITH (security_invoker = true) AS
SELECT
  s.client_id,
  s.ad_id,
  COALESCE(MAX(s.ad_name), s.ad_id) AS ad_name,
  COALESCE(MAX(s.campaign_name), MAX(s.campaign_id)) AS campaign_name,
  MIN(s.spend_date) AS first_spend_date,
  MAX(s.spend_date) AS last_spend_date,
  ROUND(SUM(s.spend_usd), 2) AS total_spend_usd,
  SUM(s.clicks) AS total_clicks,
  COUNT(DISTINCT e.session_id) FILTER (WHERE e.event_type = 'qualified_thank_you' AND e.qualified) AS qualified_leads,
  COUNT(DISTINCT e.session_id) FILTER (WHERE e.event_type = 'call_booked') AS calls_booked,
  COUNT(DISTINCT e.session_id) FILTER (WHERE e.event_type = 'call_showed') AS calls_showed,
  COUNT(DISTINCT e.session_id) FILTER (WHERE e.event_type = 'closed_won') AS deals_won,
  COALESCE(SUM(e.deal_value_usd) FILTER (WHERE e.event_type = 'closed_won'), 0) AS closed_won_revenue_usd,
  CASE
    WHEN COUNT(DISTINCT e.session_id) FILTER (WHERE e.event_type = 'call_showed') > 0
      THEN ROUND(SUM(s.spend_usd) / COUNT(DISTINCT e.session_id) FILTER (WHERE e.event_type = 'call_showed'), 2)
    ELSE NULL
  END AS cost_per_qualified_show_usd,
  CASE
    WHEN SUM(s.spend_usd) > 0
      THEN ROUND(COALESCE(SUM(e.deal_value_usd) FILTER (WHERE e.event_type = 'closed_won'), 0) / SUM(s.spend_usd), 2)
    ELSE NULL
  END AS mer
FROM public.meta_daily_spend s
LEFT JOIN public.funnel_attribution_events e
  ON e.client_id = s.client_id
  AND e.ad_id = s.ad_id
GROUP BY s.client_id, s.ad_id;

REVOKE ALL ON TABLE public.v_client_ad_mer_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_client_ad_mer_daily TO service_role;

NOTIFY pgrst, 'reload schema';
