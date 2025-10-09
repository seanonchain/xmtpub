-- scion-platform Supabase schema
-- Enable uuid gen if not present
create extension if not exists pgcrypto;
create extension if not exists pg_cron;


-- enum for agent involvement
create type public.room_kind as enum ('default', 'agent_created', 'agent_promoted', 'superadmin');

-- Rooms (XMTP groups)
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  conversation_id text unique not null,       -- XMTP group/DM id
  name text,
  description text,
  image_url text,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  -- Optional metadata maintained by the agent
  participant_inbox_ids text[] default '{}'::text[],
  last_message_xmtp_id text,
  originating_conversation_id text
);

alter table public.rooms
  add column if not exists kind public.room_kind not null default 'default';

create index if not exists idx_rooms_kind on public.rooms(kind);


-- Members (by room)
create table if not exists public.room_members (
  room_id uuid references public.rooms(id) on delete cascade,
  inbox_id text not null,
  address text,
  basename text,
  ens_name text,
  primary key (room_id, inbox_id)
);

-- Messages (read-only from XMTP agent)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete cascade,
  xmtp_message_id text unique not null,
  sender_inbox_id text not null,
  sender_address text,
  content_type text default 'text',
  content text,
  sent_at timestamptz not null
);

-- Trollbox (write via API)
create table if not exists public.trollbox_messages (
  id uuid primary key default gen_random_uuid(),
  sender_address text not null,
  basename text,
  ens_name text,
  content text not null check (length(content) <= 2000),
  created_at timestamptz not null default now()
);

-- Auth sessions (server-side cookie backing store)
create table if not exists public.auth_sessions (
  token text primary key,
  address text not null,
  wallet_type text not null default 'baseAccount',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_auth_sessions_expires_at on public.auth_sessions (expires_at);

-- Indexes
create index if not exists idx_rooms_last_message_at on public.rooms (last_message_at desc);
create index if not exists idx_messages_room_sent on public.messages (room_id, sent_at desc);

-- Search index (materialized view)
drop materialized view if exists public.room_search_index;
create materialized view public.room_search_index as
select
  r.id as room_id,
  r.name,
  coalesce(string_agg(coalesce(m.basename, m.ens_name, m.address, m.inbox_id), ' '), '') as member_text,
  to_tsvector('simple',
      coalesce(r.name,'') || ' ' ||
      coalesce(string_agg(coalesce(m.basename, m.ens_name, m.address, m.inbox_id), ' '), '')
  ) as document
from public.rooms r
left join public.room_members m on m.room_id = r.id
group by r.id, r.name;

create index if not exists idx_room_search_document on public.room_search_index using gin(document);

-- RLS policies: public read-only; server-role writes
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.messages enable row level security;
alter table public.trollbox_messages enable row level security;
alter table public.auth_sessions enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rooms' and policyname = 'public read rooms') then
    create policy "public read rooms" on public.rooms for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'room_members' and policyname = 'public read members') then
    create policy "public read members" on public.room_members for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'messages' and policyname = 'public read messages') then
    create policy "public read messages" on public.messages for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'trollbox_messages' and policyname = 'public read trollbox') then
    create policy "public read trollbox" on public.trollbox_messages for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'auth_sessions' and policyname = 'service role manage sessions') then
    create policy "service role manage sessions" on public.auth_sessions
      for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
  end if;
end $$;

-- Note: Enable Realtime (postgres_changes) on rooms, messages, trollbox_messages in the Supabase dashboard.
-- Optional: schedule a cron job to refresh materialized view:
--   select cron.schedule('refresh_room_search', '*/5 * * * *', $$ refresh materialized view concurrently room_search_index; $$);
