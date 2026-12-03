-- ============================================================================
-- Migration: 20261205020000_shared_distributed_rate_limits.sql
-- Purpose:   Atomic, cross-replica, restart-proof Postgres rate-limit counters
--            shared across all Railway storefront instances.
-- Security:  RLS enabled with zero anon/authenticated access; service_role only.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  bucket_key      text        PRIMARY KEY,
  window_start    timestamptz NOT NULL DEFAULT now(),
  window_seconds  integer     NOT NULL CHECK (window_seconds > 0 AND window_seconds <= 86400),
  hit_count       integer     NOT NULL DEFAULT 1 CHECK (hit_count >= 0),
  expires_at      timestamptz NOT NULL,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_expires_at
  ON public.api_rate_limits (expires_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_bucket_key     text,
  p_limit          integer,
  p_window_seconds integer
)
RETURNS TABLE (
  allowed              boolean,
  current_count        integer,
  remaining            integer,
  reset_at             bigint,
  retry_after_seconds  integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now         timestamptz := now();
  v_key         text        := left(coalesce(trim(p_bucket_key), ''), 200);
  v_limit       integer     := greatest(1, least(coalesce(p_limit, 1), 100000));
  v_window      integer     := greatest(1, least(coalesce(p_window_seconds, 60), 86400));
  v_count       integer;
  v_expires_at  timestamptz;
  v_retry_secs  integer;
BEGIN
  IF v_key = '' THEN
    RETURN QUERY SELECT false, v_limit + 1, 0, extract(epoch FROM v_now + make_interval(secs => v_window))::bigint, v_window;
    RETURN;
  END IF;

  INSERT INTO public.api_rate_limits (
    bucket_key,
    window_start,
    window_seconds,
    hit_count,
    expires_at,
    updated_at
  )
  VALUES (
    v_key,
    v_now,
    v_window,
    1,
    v_now + make_interval(secs => v_window),
    v_now
  )
  ON CONFLICT (bucket_key) DO UPDATE
    SET window_start = CASE
          WHEN public.api_rate_limits.expires_at <= v_now THEN v_now
          ELSE public.api_rate_limits.window_start
        END,
        window_seconds = CASE
          WHEN public.api_rate_limits.expires_at <= v_now THEN v_window
          ELSE public.api_rate_limits.window_seconds
        END,
        expires_at = CASE
          WHEN public.api_rate_limits.expires_at <= v_now THEN v_now + make_interval(secs => v_window)
          ELSE public.api_rate_limits.expires_at
        END,
        hit_count = CASE
          WHEN public.api_rate_limits.expires_at <= v_now THEN 1
          ELSE least(public.api_rate_limits.hit_count + 1, v_limit + 1)
        END,
        updated_at = v_now
  RETURNING public.api_rate_limits.hit_count, public.api_rate_limits.expires_at
  INTO v_count, v_expires_at;

  -- Lightweight probabilistic garbage collection of expired windows (bounded to 200 rows)
  IF random() < 0.02 THEN
    DELETE FROM public.api_rate_limits
    WHERE ctid IN (
      SELECT ctid
      FROM public.api_rate_limits
      WHERE public.api_rate_limits.expires_at < v_now - interval '15 minutes'
      LIMIT 200
    );
  END IF;

  v_retry_secs := greatest(1, ceil(extract(epoch FROM (v_expires_at - v_now)))::integer);

  RETURN QUERY SELECT
    (v_count <= v_limit),
    v_count,
    greatest(0, v_limit - v_count),
    ceil(extract(epoch FROM v_expires_at))::bigint,
    CASE WHEN v_count <= v_limit THEN 0 ELSE v_retry_secs END;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO service_role;
