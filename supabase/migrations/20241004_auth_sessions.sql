-- Migration: add auth_sessions table and cleanup job
create table if not exists public.auth_sessions (
  token text primary key,
  address text not null,
  wallet_type text not null default 'baseAccount',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_auth_sessions_expires_at on public.auth_sessions (expires_at);

alter table public.auth_sessions enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'auth_sessions'
      and policyname = 'service role manage sessions'
  ) then
    create policy "service role manage sessions" on public.auth_sessions
      for all using (auth.role() = 'service_role')
      with check (auth.role() = 'service_role');
  end if;
end $$;

-- Ensure pg_cron exists before scheduling cleanup
create extension if not exists pg_cron;

-- Hourly cleanup of expired sessions
select cron.schedule(
  'cleanup_auth_sessions',
  '15 * * * *',
  $$ delete from public.auth_sessions where expires_at <= now(); $$
) where not exists (
  select 1 from cron.job where jobname = 'cleanup_auth_sessions'
);

-- Make sure auth_sessions participates in realtime publication (no-op if already added)
begin;
  do $$ begin
    perform 1
    from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'auth_sessions';
    if not found then
      alter publication supabase_realtime add table public.auth_sessions;
    end if;
  end $$;
commit;
