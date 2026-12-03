-- =============================================================================
-- Sales Autonomy — Legacy Public Schema Lockdown & Function Search-Path Hardening
-- Migration: 20261205010000_lock_legacy_anon_and_function_search_paths.sql
--
-- All active storefront APIs and pipelines access Postgres strictly server-side
-- via `service_role`. Browser clients use Supabase Auth (`/auth/v1/*`) only and
-- perform zero direct PostgREST/GraphQL table queries.
--
-- 1. Revokes `PUBLIC`, `anon`, and `authenticated` privileges on all exposed
--    `public` tables and views while preserving full `service_role` access.
-- 2. Revokes `EXECUTE` from `PUBLIC`, `anon`, and `authenticated` on all 4
--    `SECURITY DEFINER` RPC functions in `public`.
-- 3. Locks `SET search_path = public, pg_temp` on all 12 mutable `public`
--    functions flagged by Supabase Security Advisors.
-- =============================================================================

-- 1. Revoke anon/authenticated access across all public tables & views
DO $$
DECLARE
  rec record;
BEGIN
  FOR rec IN
    SELECT c.relname, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p', 'v', 'm')
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', rec.relname);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', rec.relname);
  END LOOP;
END
$$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

-- 2. Revoke public/anon/authenticated EXECUTE on SECURITY DEFINER RPCs
DO $$
DECLARE
  sig text;
  secdef_sigs text[] := ARRAY[
    'public.claim_ghost_profile(text, uuid, uuid)',
    'public.compute_match_score(uuid, uuid)',
    'public.compute_profile_completeness(uuid)',
    'public.rls_auto_enable()'
  ];
BEGIN
  FOREACH sig IN ARRAY secdef_sigs LOOP
    IF to_regprocedure(sig) IS NOT NULL THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', sig);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', sig);
    END IF;
  END LOOP;
END
$$;

-- 3. Lock search_path on all mutable public functions
DO $$
DECLARE
  sig text;
  fn_sigs text[] := ARRAY[
    'public.check_castore_append_only()',
    'public.claim_ghost_profile(text, uuid, uuid)',
    'public.compute_castore_hash_chain()',
    'public.compute_match_score(uuid, uuid)',
    'public.compute_profile_completeness(uuid)',
    'public.fn_provenance_update(uuid, text, jsonb, jsonb, integer)',
    'public.jsonb_object_keys_array(jsonb)',
    'public.jsonb_safe_merge(jsonb, jsonb)',
    'public.set_sa_aggregate_name()',
    'public.update_discovery_rooms_timestamp()',
    'public.update_ghost_updated_at()',
    'public.verify_proof_of_work(character varying)'
  ];
BEGIN
  FOREACH sig IN ARRAY fn_sigs LOOP
    IF to_regprocedure(sig) IS NOT NULL THEN
      EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', sig);
    END IF;
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';
