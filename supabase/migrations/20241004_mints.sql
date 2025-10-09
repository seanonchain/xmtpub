-- Durable mint saga tables

-- Enum types for run/step/event/tx statuses
create type if not exists public.mint_run_status as enum (
  'pending',
  'running',
  'awaiting_input',
  'succeeded',
  'failed',
  'canceled'
);

create type if not exists public.mint_step_status as enum (
  'queued',
  'running',
  'succeeded',
  'failed',
  'compensating',
  'compensated'
);

create type if not exists public.mint_event_kind as enum (
  'run_started',
  'run_succeeded',
  'run_failed',
  'step_started',
  'step_succeeded',
  'step_failed',
  'awaiting_input',
  'tx_submitted',
  'tx_confirmed',
  'note'
);

create type if not exists public.chain_tx_status as enum (
  'pending',
  'confirmed',
  'failed'
);

-- Saga runs
create table if not exists public.mint_runs (
  id uuid primary key default gen_random_uuid(),
  purchaser_address text not null,
  hex_id text not null,
  payment_id text,
  chosen_name text,
  status public.mint_run_status not null default 'pending',
  current_step text,
  error_code text,
  error_context jsonb default '{}'::jsonb,
  workflow_version int not null default 1,
  leased_by text,
  lease_expires_at timestamptz,
  dead_letter boolean not null default false,
  priority int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists mint_runs_hex_unique on public.mint_runs (hex_id);
create unique index if not exists mint_runs_hex_active_idx
  on public.mint_runs (hex_id)
  where status in ('pending','running','awaiting_input');
create index if not exists mint_runs_status_idx on public.mint_runs (status, priority desc, created_at desc);

-- Workflow definitions
create table if not exists public.workflow_steps (
  workflow_version int not null,
  ordinal int not null,
  name text not null,
  depends_on text[] default '{}',
  primary key (workflow_version, ordinal)
);

insert into public.workflow_steps (workflow_version, ordinal, name, depends_on)
values
  (1, 1, 'create_server_wallet', '{}'),
  (1, 2, 'register_basename', '{create_server_wallet}'),
  (1, 3, 'set_primary_name', '{create_server_wallet,register_basename}'),
  (1, 4, 'register_xmtp_identity', '{create_server_wallet}'),
  (1, 5, 'mint_owner_nft', '{create_server_wallet}'),
  (1, 6, 'mint_agent_nft', '{create_server_wallet}'),
  (1, 7, 'deploy_token', '{create_server_wallet}'),
  (1, 8, 'deploy_scion_agent', '{create_server_wallet,register_xmtp_identity}'),
  (1, 9, 'join_agents_group', '{register_xmtp_identity,deploy_scion_agent}')
on conflict do nothing;

-- Per-step execution records
create table if not exists public.mint_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.mint_runs(id) on delete cascade,
  step_name text not null,
  attempt int not null default 1,
  status public.mint_step_status not null default 'queued',
  idempotency_key text not null,
  outputs jsonb default '{}'::jsonb,
  error text,
  error_context jsonb default '{}'::jsonb,
  backoff_until timestamptz,
  timeout_at timestamptz,
  attempt_count int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists mint_steps_run_step_idx on public.mint_steps (run_id, step_name);
create unique index if not exists mint_steps_run_step_unique on public.mint_steps (run_id, step_name);
create unique index if not exists mint_steps_idempotency_idx on public.mint_steps (idempotency_key);

-- Chain transaction tracker
create table if not exists public.chain_txs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.mint_runs(id) on delete cascade,
  step_id uuid references public.mint_steps(id) on delete cascade,
  chain_id int not null,
  tx_hash text not null,
  status public.chain_tx_status not null default 'pending',
  confirmations int not null default 0,
  to_addr text,
  from_addr text,
  function_sig text,
  args jsonb default '{}'::jsonb,
  replaces_tx_hash text,
  replaced_by_tx_hash text,
  first_confirmed_at timestamptz,
  first_seen timestamptz not null default now(),
  last_updated timestamptz not null default now(),
  unique (tx_hash)
);

create index if not exists chain_txs_run_idx on public.chain_txs (run_id);
create index if not exists chain_txs_status_idx on public.chain_txs (status, chain_id);
create index if not exists chain_txs_replaces_idx on public.chain_txs (replaces_tx_hash);

-- Event stream for UI timelines
create table if not exists public.mint_events (
  id bigserial primary key,
  run_id uuid not null references public.mint_runs(id) on delete cascade,
  step_name text,
  kind public.mint_event_kind not null,
  data jsonb not null default '{}'::jsonb,
  ts timestamptz not null default now()
);

create index if not exists mint_events_run_ts_idx on public.mint_events (run_id, ts desc);

-- Outbox for exactly-once relay
create table if not exists public.event_outbox (
  id bigserial primary key,
  stream text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  published boolean not null default false,
  published_at timestamptz
);

create index if not exists event_outbox_stream_idx on public.event_outbox (stream, created_at);
create index if not exists event_outbox_published_idx on public.event_outbox (published, created_at);

-- RLS configuration: public read, service-role manage
alter table public.mint_runs enable row level security;
alter table public.mint_steps enable row level security;
alter table public.chain_txs enable row level security;
alter table public.mint_events enable row level security;
alter table public.event_outbox enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mint_runs' and policyname = 'mint_runs_public_read'
  ) then
    create policy mint_runs_public_read
      on public.mint_runs
      for select
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mint_runs' and policyname = 'mint_runs_service_manage'
  ) then
    create policy mint_runs_service_manage
      on public.mint_runs
      for all
      using (auth.role() = 'service_role')
      with check (auth.role() = 'service_role');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mint_steps' and policyname = 'mint_steps_public_read'
  ) then
    create policy mint_steps_public_read
      on public.mint_steps
      for select
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mint_steps' and policyname = 'mint_steps_service_manage'
  ) then
    create policy mint_steps_service_manage
      on public.mint_steps
      for all
      using (auth.role() = 'service_role')
      with check (auth.role() = 'service_role');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chain_txs' and policyname = 'chain_txs_public_read'
  ) then
    create policy chain_txs_public_read
      on public.chain_txs
      for select
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chain_txs' and policyname = 'chain_txs_service_manage'
  ) then
    create policy chain_txs_service_manage
      on public.chain_txs
      for all
      using (auth.role() = 'service_role')
      with check (auth.role() = 'service_role');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mint_events' and policyname = 'mint_events_public_read'
  ) then
    create policy mint_events_public_read
      on public.mint_events
      for select
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mint_events' and policyname = 'mint_events_service_manage'
  ) then
    create policy mint_events_service_manage
      on public.mint_events
      for all
      using (auth.role() = 'service_role')
      with check (auth.role() = 'service_role');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'event_outbox' and policyname = 'event_outbox_service_manage'
  ) then
    create policy event_outbox_service_manage
      on public.event_outbox
      for all
      using (auth.role() = 'service_role')
      with check (auth.role() = 'service_role');
  end if;
end
$$;

-- Publish tables to realtime
alter publication supabase_realtime add table public.mint_runs;
alter publication supabase_realtime add table public.mint_steps;
alter publication supabase_realtime add table public.chain_txs;
alter publication supabase_realtime add table public.mint_events;
alter publication supabase_realtime add table public.event_outbox;

-- Lease helpers
create or replace function public.claim_next_mint_run(
  p_worker text,
  p_lease_seconds int
)
returns public.mint_runs
language sql
as $$
  with candidate as (
    select id
    from public.mint_runs
    where status in ('pending','running','awaiting_input')
      and coalesce(dead_letter, false) = false
      and (lease_expires_at is null or lease_expires_at < now())
    order by priority desc, created_at asc
    limit 1
    for update skip locked
  )
  update public.mint_runs
  set
    leased_by = p_worker,
    lease_expires_at = now() + make_interval(secs => greatest(p_lease_seconds, 5)),
    updated_at = now()
  where id in (select id from candidate)
  returning public.mint_runs.*;
$$;

create or replace function public.extend_mint_run_lease(
  p_run_id uuid,
  p_worker text,
  p_lease_seconds int
)
returns public.mint_runs
language sql
as $$
  update public.mint_runs
  set
    lease_expires_at = now() + make_interval(secs => greatest(p_lease_seconds, 5)),
    leased_by = p_worker,
    updated_at = now()
  where id = p_run_id
    and (leased_by is null or leased_by = p_worker)
  returning public.mint_runs.*;
$$;
