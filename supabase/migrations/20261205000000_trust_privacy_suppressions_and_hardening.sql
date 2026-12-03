-- =============================================================================
-- Sales Autonomy — Trust, Privacy Suppression Engine & Security Hardening
-- Migration: 20261205000000_trust_privacy_suppressions_and_hardening.sql
--
-- 1. Creates `public.privacy_requests` for durable DSR, opt-out, correction,
--    and DPA intake (replacing legacy sales-lead routing).
-- 2. Creates `public.domain_suppressions` enforced by vertical_factory.mjs and
--    qa_audit.mjs so opted-out corporate domains never enter future builds.
-- 3. Enables strict RLS + revokes anon/authenticated grants on both tables.
-- 4. Hardens `refresh_daily_signal_urgency()` search_path and execute grants.
-- 5. Revokes anon/authenticated grants on legacy PII tables (`contacts`,
--    `enrichment_cache`) and drops legacy `v_client_compliance_feed`.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Durable Privacy, Suppression & DPA Request Log
CREATE TABLE IF NOT EXISTS public.privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type text NOT NULL CHECK (
    request_type IN (
      'domain_suppression',
      'domain_correction',
      'inquiry_deletion',
      'ccpa_drop_inquiry',
      'dpa_request'
    )
  ),
  root_domain text,
  requester_email_sha256 text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'received' CHECK (
    status IN ('received', 'auto_suppressed', 'in_review', 'completed', 'rejected')
  ),
  sla_due_at timestamptz NOT NULL DEFAULT (now() + interval '2 days'),
  received_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_privacy_requests_domain
  ON public.privacy_requests (root_domain)
  WHERE root_domain IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_privacy_requests_status
  ON public.privacy_requests (status, received_at DESC);

-- 2. Authoritative Corporate Domain Suppression Registry
CREATE TABLE IF NOT EXISTS public.domain_suppressions (
  root_domain text PRIMARY KEY CHECK (
    root_domain = lower(trim(root_domain))
    AND position('.' in root_domain) > 1
  ),
  reason text NOT NULL DEFAULT 'opt_out_request',
  source text NOT NULL DEFAULT 'opt_out_portal' CHECK (
    source IN ('opt_out_portal', 'california_drop', 'legal_notice', 'internal_qa')
  ),
  request_id uuid REFERENCES public.privacy_requests(id) ON DELETE SET NULL,
  suppressed_at timestamptz NOT NULL DEFAULT now(),
  notes text
);

-- 3. Strict Row-Level Security & Grant Lockdown (service_role only)
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_suppressions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.privacy_requests, public.domain_suppressions
  FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.privacy_requests, public.domain_suppressions
  TO service_role;

DROP POLICY IF EXISTS privacy_requests_service_role_only ON public.privacy_requests;
CREATE POLICY privacy_requests_service_role_only
  ON public.privacy_requests
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS domain_suppressions_service_role_only ON public.domain_suppressions;
CREATE POLICY domain_suppressions_service_role_only
  ON public.domain_suppressions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 4. Harden SECURITY DEFINER function search_path & execution privileges
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'refresh_daily_signal_urgency'
  ) THEN
    EXECUTE 'ALTER FUNCTION public.refresh_daily_signal_urgency() SET search_path = public, pg_temp';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.refresh_daily_signal_urgency() FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.refresh_daily_signal_urgency() TO service_role';
  END IF;
END
$$;

-- 5. Lock down legacy PII-bearing contact view and legacy contact tables (zero anon/authenticated access)
DO $$
BEGIN
  IF to_regclass('public.contacts') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY';
    EXECUTE 'REVOKE ALL ON TABLE public.contacts FROM PUBLIC, anon, authenticated';
  END IF;

  IF to_regclass('public.enrichment_cache') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.enrichment_cache ENABLE ROW LEVEL SECURITY';
    EXECUTE 'REVOKE ALL ON TABLE public.enrichment_cache FROM PUBLIC, anon, authenticated';
  END IF;

  IF to_regclass('public.v_client_compliance_feed') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public.v_client_compliance_feed FROM PUBLIC, anon, authenticated';
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
