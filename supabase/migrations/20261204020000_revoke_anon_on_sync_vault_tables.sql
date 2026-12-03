-- Lock down all 9 private sync, outbox, credential vault, and connect-token tables
-- so anon and authenticated roles cannot discover or query them via PostgREST/GraphQL.
-- Only service_role (backend API routes and pipeline scripts) has access.

revoke all on table
  public.client_accounts,
  public.client_weekly_deltas,
  public.workspaces,
  public.sync_runs,
  public.sync_events,
  public.delivery_destinations,
  public.delivery_attempts,
  public.tenant_credentials,
  public.client_connect_tokens
from anon, authenticated;

grant all on table
  public.client_accounts,
  public.client_weekly_deltas,
  public.workspaces,
  public.sync_runs,
  public.sync_events,
  public.delivery_destinations,
  public.delivery_attempts,
  public.tenant_credentials,
  public.client_connect_tokens
to service_role;

grant usage, select on sequence public.sync_events_cursor_id_seq to service_role;

notify pgrst, 'reload schema';
