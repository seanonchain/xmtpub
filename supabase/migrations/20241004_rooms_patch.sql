-- Patch: Align rooms schema with agent expectations and extend enum for superadmin

-- Add missing enum value 'superadmin' if not present
do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_enum e on t.oid = e.enumtypid
    where t.typname = 'room_kind'
      and e.enumlabel = 'superadmin'
  ) then
    alter type public.room_kind add value 'superadmin';
  end if;
exception when duplicate_object then
  -- Ignore if concurrent process added it
  null;
end $$;

-- Add missing columns if not exist
alter table public.rooms
  add column if not exists participant_inbox_ids text[] default '{}'::text[];

alter table public.rooms
  add column if not exists last_message_xmtp_id text;

alter table public.rooms
  add column if not exists originating_conversation_id text;

-- Optional: future index helpers (keep commented to avoid non-essential bloat)
-- create index if not exists rooms_conversation_id_idx on public.rooms (conversation_id);

