-- Sales Autonomy — One-Time Expiring Client Credential Drop Tokens
-- Lets clients connect HubSpot, Salesforce, Clay, or Webhook destinations in <2 minutes
-- with zero login, zero dashboard, and zero credentials sent over Slack or email.
-- Raw tokens are never stored; only their SHA-256 hash lives in this table.

create table if not exists public.client_connect_tokens (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  organization_name text not null,
  token_hash text not null unique,
  allowed_providers text[] not null
    default array['hubspot', 'salesforce', 'clay_webhook', 'webhook']::text[],
  white_label_brand text,
  white_label_prefix text,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_provider text,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_client_connect_tokens_tenant
  on public.client_connect_tokens (tenant_id, created_at desc);

alter table public.client_connect_tokens enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'client_connect_tokens'
      and policyname = 'service_role_full_access_client_connect_tokens'
  ) then
    create policy service_role_full_access_client_connect_tokens
      on public.client_connect_tokens
      for all
      to service_role
      using (true)
      with check (true);
  end if;
end $$;
