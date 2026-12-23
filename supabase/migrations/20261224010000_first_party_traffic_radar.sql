-- =============================================================================
-- Sales Autonomy — First-Party Traffic Radar
-- Migration: 20261224010000_first_party_traffic_radar.sql
--
-- Cookieless, ad-blocker-proof, first-party pageview, referrer, UTM, geo, CTA,
-- and quiz-step telemetry stored inside Sales Autonomy's own Supabase database.
-- Zero raw IP addresses and zero personal PII stored (daily salted HMAC hash).
-- Strict service_role-only RLS on every table and reporting view.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.site_traffic_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_host text NOT NULL DEFAULT 'www.salesautonomy.com',
  event_type text NOT NULL CHECK (
    event_type IN ('pageview', 'cta_click', 'quiz_step', 'outbound_click')
  ),
  path text NOT NULL,
  event_name text,
  visitor_hash text NOT NULL,
  session_id text NOT NULL,
  referrer_host text NOT NULL DEFAULT 'direct',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  ref_code text,
  campaign_id text,
  adset_id text,
  ad_id text,
  device_type text NOT NULL DEFAULT 'desktop'
    CHECK (device_type IN ('desktop', 'mobile', 'tablet', 'bot')),
  browser text NOT NULL DEFAULT 'Other',
  country text,
  region text,
  city text,
  viewport_w integer,
  viewport_h integer,
  is_bot boolean NOT NULL DEFAULT false,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_site_traffic_occurred
  ON public.site_traffic_events (occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_traffic_human_path
  ON public.site_traffic_events (path, occurred_at DESC)
  WHERE is_bot = false;

CREATE INDEX IF NOT EXISTS idx_site_traffic_visitor_day
  ON public.site_traffic_events (visitor_hash, occurred_at DESC)
  WHERE is_bot = false;

CREATE INDEX IF NOT EXISTS idx_site_traffic_session
  ON public.site_traffic_events (session_id, occurred_at DESC);

-- Strict service_role-only RLS lock (no anon or authenticated access)
ALTER TABLE public.site_traffic_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_traffic_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.site_traffic_events TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'site_traffic_events'
      AND policyname = 'site_traffic_events_service_role_only'
  ) THEN
    CREATE POLICY site_traffic_events_service_role_only
      ON public.site_traffic_events
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- Daily human traffic summary
CREATE OR REPLACE VIEW public.v_traffic_radar_daily
WITH (security_invoker = true) AS
SELECT
  (occurred_at AT TIME ZONE 'America/Chicago')::date AS day_ct,
  COUNT(*) FILTER (WHERE event_type = 'pageview') AS pageviews,
  COUNT(DISTINCT visitor_hash) FILTER (WHERE event_type = 'pageview') AS unique_visitors,
  COUNT(DISTINCT session_id) FILTER (WHERE event_type = 'pageview') AS sessions,
  COUNT(DISTINCT session_id) FILTER (WHERE event_type = 'pageview' AND path = '/start') AS quiz_entries,
  COUNT(DISTINCT session_id) FILTER (WHERE event_type = 'cta_click') AS cta_click_sessions
FROM public.site_traffic_events
WHERE is_bot = false
GROUP BY 1
ORDER BY 1 DESC;

-- Last 7 days by page path
CREATE OR REPLACE VIEW public.v_traffic_radar_pages_7d
WITH (security_invoker = true) AS
SELECT
  path,
  COUNT(*) AS pageviews,
  COUNT(DISTINCT visitor_hash) AS unique_visitors,
  COUNT(DISTINCT session_id) AS sessions
FROM public.site_traffic_events
WHERE is_bot = false
  AND event_type = 'pageview'
  AND occurred_at >= now() - interval '7 days'
GROUP BY path
ORDER BY pageviews DESC;

-- Last 7 days by traffic source (UTM source takes priority over referrer host)
CREATE OR REPLACE VIEW public.v_traffic_radar_sources_7d
WITH (security_invoker = true) AS
SELECT
  COALESCE(NULLIF(utm_source, ''), NULLIF(referrer_host, ''), 'direct') AS source,
  COALESCE(NULLIF(utm_medium, ''), 'organic') AS medium,
  COUNT(*) FILTER (WHERE event_type = 'pageview') AS pageviews,
  COUNT(DISTINCT visitor_hash) FILTER (WHERE event_type = 'pageview') AS unique_visitors,
  COUNT(DISTINCT session_id) FILTER (WHERE event_type = 'pageview' AND path = '/start') AS quiz_entries
FROM public.site_traffic_events
WHERE is_bot = false
  AND occurred_at >= now() - interval '7 days'
GROUP BY 1, 2
ORDER BY unique_visitors DESC, pageviews DESC;

-- Last 7 days /start quiz step progression
CREATE OR REPLACE VIEW public.v_traffic_radar_quiz_funnel_7d
WITH (security_invoker = true) AS
SELECT
  event_name AS step,
  COUNT(DISTINCT session_id) AS sessions,
  COUNT(*) AS events
FROM public.site_traffic_events
WHERE is_bot = false
  AND event_type = 'quiz_step'
  AND occurred_at >= now() - interval '7 days'
GROUP BY event_name
ORDER BY sessions DESC;

REVOKE ALL ON TABLE public.v_traffic_radar_daily FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.v_traffic_radar_pages_7d FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.v_traffic_radar_sources_7d FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.v_traffic_radar_quiz_funnel_7d FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.v_traffic_radar_daily TO service_role;
GRANT SELECT ON TABLE public.v_traffic_radar_pages_7d TO service_role;
GRANT SELECT ON TABLE public.v_traffic_radar_sources_7d TO service_role;
GRANT SELECT ON TABLE public.v_traffic_radar_quiz_funnel_7d TO service_role;

NOTIFY pgrst, 'reload schema';
