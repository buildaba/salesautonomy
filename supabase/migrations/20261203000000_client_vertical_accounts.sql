-- Multi-Tenant Pure Corporate Account Intelligence Tables
-- Zero personal PII stored: entity-level accounts, custom fit columns, source proof, and Monday deltas.

create table if not exists public.client_accounts (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  external_account_id text not null,
  vertical text not null default 'CUSTOM_VERTICAL',
  parent_company text not null,
  domain text,
  hq_city text,
  hq_state text,
  operating_states text[] not null default '{}',
  location_count integer not null default 1,
  team_page_url text,
  target_buyer_titles text[] not null default '{}',
  custom_fit_fields jsonb not null default '{}'::jsonb,
  raw_fact text not null,
  fit_rule_passed text not null,
  source_url text,
  confidence_status text not null default 'verified'
    check (confidence_status in ('verified', 'partial', 'not_verified')),
  record_status text not null default 'active'
    check (record_status in ('active', 'acquired', 'closed', 'out_of_fit')),
  priority_score integer not null default 75
    check (priority_score >= 0 and priority_score <= 100),
  payload_sha256 text not null,
  last_checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, external_account_id)
);

create index if not exists idx_client_accounts_tenant on public.client_accounts (tenant_id);
create index if not exists idx_client_accounts_tenant_state on public.client_accounts (tenant_id, hq_state);
create index if not exists idx_client_accounts_tenant_status on public.client_accounts (tenant_id, record_status);
create index if not exists idx_client_accounts_domain on public.client_accounts (tenant_id, domain);

create table if not exists public.client_weekly_deltas (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  external_account_id text not null,
  parent_company text not null,
  domain text,
  hq_city text,
  hq_state text,
  change_type text not null
    check (change_type in ('new_account', 'expansion', 'permit', 'tech_change', 'ownership_shift', 'closed', 'updated')),
  raw_fact text not null,
  why_it_matters text not null,
  source_url text,
  detected_on date not null default current_date,
  payload_sha256 text,
  created_at timestamptz not null default now()
);

create index if not exists idx_client_deltas_tenant_date
  on public.client_weekly_deltas (tenant_id, detected_on desc);

alter table public.client_accounts enable row level security;
alter table public.client_weekly_deltas enable row level security;

-- Service role manages all tenant data; anon/public cannot read client workspaces directly.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'client_accounts' and policyname = 'service_role_full_access_client_accounts'
  ) then
    create policy service_role_full_access_client_accounts
      on public.client_accounts
      for all
      to service_role
      using (true)
      with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'client_weekly_deltas' and policyname = 'service_role_full_access_client_deltas'
  ) then
    create policy service_role_full_access_client_deltas
      on public.client_weekly_deltas
      for all
      to service_role
      using (true)
      with check (true);
  end if;
end $$;
