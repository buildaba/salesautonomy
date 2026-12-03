-- Sales Autonomy — Canonical Sync Outbox, Delivery Destinations & Encrypted Credential Vault
-- Powers multi-tenant Monday delta diffing, signed webhooks (Clay/Zapier/Make/n8n/Custom),
-- batch HubSpot/Salesforce sync, cursor REST API (/api/v1/sync/changes), and Monday digests.
-- Strictly zero personal PII stored anywhere in these tables.

-- 1. Upgrade public.client_accounts for clean custom columns, lookup identifiers, and keyset pagination
alter table public.client_accounts
  add column if not exists pipeline_meta jsonb not null default '{}'::jsonb,
  add column if not exists identifiers jsonb not null default '{}'::jsonb;

create index if not exists idx_client_accounts_tenant_domain_lower
  on public.client_accounts (tenant_id, lower(domain));

create index if not exists idx_client_accounts_tenant_cursor
  on public.client_accounts (tenant_id, priority_score desc, external_account_id asc);

create index if not exists idx_client_accounts_tenant_updated
  on public.client_accounts (tenant_id, updated_at desc);

create index if not exists idx_client_accounts_identifiers_gin
  on public.client_accounts using gin (identifiers);

-- 2. Upgrade public.client_weekly_deltas for idempotent Monday retries
alter table public.client_weekly_deltas
  add column if not exists run_id uuid,
  add column if not exists idempotency_key text;

create unique index if not exists idx_client_deltas_tenant_idempotency
  on public.client_weekly_deltas (tenant_id, idempotency_key)
  where idempotency_key is not null;

-- 3. Multi-tenant workspace registry (supports agency parent orgs + white-label config)
create table if not exists public.workspaces (
  tenant_id text primary key,
  parent_org_id text,
  organization_name text not null,
  plan_tier text not null default 'custom_build'
    check (plan_tier in ('sandbox', 'custom_build', 'weekly_sync', 'agency_partner')),
  status text not null default 'active'
    check (status in ('active', 'paused', 'archived')),
  weekly_sync_enabled boolean not null default false,
  config_path text,
  pipeline_config jsonb not null default '{}'::jsonb,
  white_label_config jsonb not null default '{}'::jsonb,
  digest_recipients text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workspaces_weekly_active
  on public.workspaces (weekly_sync_enabled, status);

create index if not exists idx_workspaces_parent_org
  on public.workspaces (parent_org_id)
  where parent_org_id is not null;

-- 4. Canonical sync run ledger (one row per build or Monday refresh)
create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  vertical text not null default 'CUSTOM_VERTICAL',
  run_mode text not null default 'weekly_sync'
    check (run_mode in ('initial_build', 'weekly_sync', 'manual_replay', 'dry_run')),
  status text not null default 'running'
    check (status in ('running', 'qa_failed', 'completed', 'partial_delivery_failure', 'failed')),
  qa_passed boolean not null default false,
  accounts_total integer not null default 0,
  accounts_created integer not null default 0,
  accounts_updated integer not null default 0,
  accounts_disqualified integer not null default 0,
  signals_detected integer not null default 0,
  artifacts jsonb not null default '{}'::jsonb,
  summary_markdown text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_sync_runs_tenant_started
  on public.sync_runs (tenant_id, started_at desc);

-- 5. Canonical immutable outbox (monotonic cursor_id feeds Push webhooks, CRM batch sync, and Pull REST API)
create table if not exists public.sync_events (
  cursor_id bigserial primary key,
  event_id uuid not null unique default gen_random_uuid(),
  tenant_id text not null,
  run_id uuid references public.sync_runs(id) on delete set null,
  external_account_id text,
  event_type text not null
    check (event_type in (
      'account.created',
      'account.updated',
      'account.disqualified',
      'signal.detected',
      'sync.weekly_digest'
    )),
  idempotency_key text not null,
  payload jsonb not null,
  changed_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, idempotency_key)
);

create index if not exists idx_sync_events_tenant_cursor
  on public.sync_events (tenant_id, cursor_id asc);

create index if not exists idx_sync_events_tenant_run
  on public.sync_events (tenant_id, run_id, cursor_id asc);

create index if not exists idx_sync_events_tenant_created
  on public.sync_events (tenant_id, created_at desc);

-- 6. Delivery destinations (webhooks, Clay, HubSpot, Salesforce, Monday email digest)
create table if not exists public.delivery_destinations (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  name text not null,
  destination_type text not null
    check (destination_type in ('webhook', 'clay_webhook', 'hubspot', 'salesforce', 'email_digest')),
  is_active boolean not null default true,
  target_url text,
  payload_mode text not null default 'flat_record'
    check (payload_mode in ('flat_record', 'envelope_single', 'envelope_batch')),
  event_types text[] not null
    default array['account.created', 'account.updated', 'account.disqualified', 'signal.detected']::text[],
  signing_secret_encrypted text,
  custom_headers_encrypted text,
  config jsonb not null default '{}'::jsonb,
  last_delivered_cursor bigint not null default 0,
  last_status text,
  last_delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_delivery_destinations_tenant_active
  on public.delivery_destinations (tenant_id, is_active);

-- 7. Delivery attempts ledger + Dead-Letter Queue (DLQ) for replayability
create table if not exists public.delivery_attempts (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  destination_id uuid not null references public.delivery_destinations(id) on delete cascade,
  run_id uuid references public.sync_runs(id) on delete set null,
  event_cursor_id bigint references public.sync_events(cursor_id) on delete set null,
  idempotency_key text not null,
  status text not null
    check (status in ('pending', 'retrying', 'succeeded', 'dead_lettered')),
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  http_status integer,
  response_excerpt text,
  error_message text,
  next_retry_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_delivery_attempts_dest_created
  on public.delivery_attempts (tenant_id, destination_id, created_at desc);

create index if not exists idx_delivery_attempts_retry_queue
  on public.delivery_attempts (status, next_retry_at)
  where status in ('pending', 'retrying');

-- 8. Per-tenant AES-256-GCM encrypted credential vault (no global .env token collisions)
create table if not exists public.tenant_credentials (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  provider text not null
    check (provider in ('hubspot', 'salesforce', 'webhook_auth', 'custom')),
  auth_mode text not null default 'private_app_token'
    check (auth_mode in ('private_app_token', 'oauth2_client_credentials', 'oauth2_refresh_token', 'bearer_token')),
  encrypted_payload text not null,
  key_version text not null default 'v1',
  metadata jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, provider)
);

create index if not exists idx_tenant_credentials_tenant_active
  on public.tenant_credentials (tenant_id, is_active);

-- 9. Strict Row-Level Security: service_role only (zero anon/public access)
alter table public.workspaces enable row level security;
alter table public.sync_runs enable row level security;
alter table public.sync_events enable row level security;
alter table public.delivery_destinations enable row level security;
alter table public.delivery_attempts enable row level security;
alter table public.tenant_credentials enable row level security;

do $$
declare
  tbl text;
  pol text;
begin
  foreach tbl in array array[
    'workspaces',
    'sync_runs',
    'sync_events',
    'delivery_destinations',
    'delivery_attempts',
    'tenant_credentials'
  ] loop
    pol := 'service_role_full_access_' || tbl;
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = tbl and policyname = pol
    ) then
      execute format(
        'create policy %I on public.%I for all to service_role using (true) with check (true)',
        pol,
        tbl
      );
    end if;
  end loop;
end $$;

-- 10. Private Supabase Storage bucket for signed weekly CSV / Parquet / Digest artifacts
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('client-deliverables', 'client-deliverables', false, 104857600)
  on conflict (id) do nothing;
exception when others then
  -- Safe no-op when running outside Supabase Storage schema
  null;
end $$;
