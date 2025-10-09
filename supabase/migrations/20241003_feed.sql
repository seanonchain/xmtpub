-- Migration: Agent Feed Events table and realtime publication

-- Create enum-free table for agent feed events
create table if not exists public.agent_feed_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  agent_id text not null,
  session_id text,
  actor_type text not null check (actor_type in ('human','agent','system')),
  actor_id text,
  source_app text not null,
  event_type text not null,
  summary text,
  payload jsonb not null default '{}'::jsonb,
  transcript text,
  artifact_url text,
  deal_id text
);

-- Indexes to support querying and retention
create index if not exists agent_feed_events_agent_created_idx
  on public.agent_feed_events (agent_id, created_at desc);

create index if not exists agent_feed_events_created_idx
  on public.agent_feed_events (created_at desc);

create index if not exists agent_feed_events_event_type_idx
  on public.agent_feed_events (event_type, created_at desc);

create index if not exists agent_feed_events_deal_id_idx
  on public.agent_feed_events (deal_id)
  where deal_id is not null;

-- Optional GIN index for payload-based searches (enable when needed)
create index if not exists agent_feed_events_payload_gin
  on public.agent_feed_events using gin (payload);

-- Enable RLS and set policies (public read by default)
alter table public.agent_feed_events enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'agent_feed_events'
      and policyname = 'agent_feed_events_public_read'
  ) then
    create policy agent_feed_events_public_read
      on public.agent_feed_events for select
      using (true);
  end if;
end $$;

-- Ensure realtime publication picks up the new table
alter publication supabase_realtime add table public.agent_feed_events;

-- Retention helper: uncomment to enable 30-day rolling window via pg_cron
-- select cron.schedule(
--   'prune_agent_feed_events',
--   '0 3 * * *',
--   $$ delete from public.agent_feed_events where created_at < now() - interval '30 days'; $$
-- );
