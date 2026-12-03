-- Drop legacy recruiting SECURITY DEFINER views flagged by Supabase Security Advisor.
-- Zero active references remain in storefront or pipelines.

drop view if exists public.candidate_os_fluency;
drop view if exists public.ghost_pipeline_stats;

notify pgrst, 'reload schema';
