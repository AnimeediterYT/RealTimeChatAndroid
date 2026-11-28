-- Local/test bootstrap for the legacy Bubble Chat schema.
-- Existing deployments retain their current rows because every object is created conditionally.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null,
  bio text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 3 and 32),
  constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 80)
);

create table if not exists public.chat_rooms (
  room_id text primary key,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint chat_rooms_code_format check (room_id ~ '^[A-Z0-9]{6}$')
);

create table if not exists public.room_memberships (
  room_id text not null references public.chat_rooms(room_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.chat_rooms(room_id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_name text not null,
  body text not null,
  reaction text,
  created_at timestamptz not null default now()
);
-- Upgrade legacy public-room message tables in place. Older deployments may
-- have no sender_id column; legacy rows remain readable only after a user joins
-- the corresponding six-character room code.
alter table public.chat_rooms
  add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.chat_rooms alter column created_by drop not null;
alter table public.chat_messages
  add column if not exists sender_id uuid references auth.users(id) on delete set null;
alter table public.chat_messages
  add column if not exists sender_name text not null default 'Member';
alter table public.chat_messages
  add column if not exists reaction text;
alter table public.chat_messages
  add column if not exists created_at timestamptz not null default now();
update public.chat_messages set sender_name='Member'
where sender_name is null or btrim(sender_name)='';
update public.chat_messages set room_id=upper(room_id)
where room_id ~* '^[A-Z0-9]{6}

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_not_self check (sender_id <> receiver_id)
);
create unique index if not exists friend_requests_one_pending_pair
  on public.friend_requests(sender_id, receiver_id) where status = 'pending';

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friendships_ordered_pair check (user_a < user_b),
  unique (user_a, user_b)
);

create table if not exists public.private_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint private_conversations_ordered_pair check (user_a < user_b),
  unique (user_a, user_b)
);

create table if not exists public.private_conversation_members (
  conversation_id uuid not null references public.private_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.private_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.private_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists private_messages_conversation_created_idx
  on public.private_messages(conversation_id, created_at);

-- The legacy profile trigger is replaced by the security migration.
create or replace function public.normalize_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  return new;
end;
$$;

alter table public.profiles enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.room_memberships enable row level security;
alter table public.chat_messages enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.private_conversations enable row level security;
alter table public.private_conversation_members enable row level security;
alter table public.private_messages enable row level security;

-- Deliberately broad legacy policies reproduce the old schema so the next
-- security migration can remove them and tests can prove that it did.
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles for select to authenticated using (true);
drop policy if exists chat_messages_select_by_room on public.chat_messages;
create policy chat_messages_select_by_room on public.chat_messages for select to anon, authenticated using (true);
drop policy if exists chat_messages_insert_public on public.chat_messages;
create policy chat_messages_insert_public on public.chat_messages for insert to anon, authenticated with check (true);
drop policy if exists chat_rooms_select_public on public.chat_rooms;
create policy chat_rooms_select_public on public.chat_rooms for select to anon, authenticated using (true);
drop policy if exists room_memberships_select_self on public.room_memberships;
create policy room_memberships_select_self on public.room_memberships for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists friend_requests_select_participant on public.friend_requests;
create policy friend_requests_select_participant on public.friend_requests for select to authenticated using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));
drop policy if exists friend_requests_insert_sender on public.friend_requests;
create policy friend_requests_insert_sender on public.friend_requests for insert to authenticated with check (sender_id = (select auth.uid()));
drop policy if exists friendships_select_member on public.friendships;
create policy friendships_select_member on public.friendships for select to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists friendships_delete_member on public.friendships;
create policy friendships_delete_member on public.friendships for delete to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists private_members_select_member on public.private_conversation_members;
create policy private_members_select_member on public.private_conversation_members for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists private_conversations_select_member on public.private_conversations;
create policy private_conversations_select_member on public.private_conversations for select to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists private_messages_select_member on public.private_messages;
create policy private_messages_select_member on public.private_messages for select to authenticated using (exists (select 1 from public.private_conversation_members m where m.conversation_id = private_messages.conversation_id and m.user_id = (select auth.uid())));
drop policy if exists private_messages_insert_member on public.private_messages;
create policy private_messages_insert_member on public.private_messages for insert to authenticated with check (sender_id = (select auth.uid()) and exists (select 1 from public.private_conversation_members m where m.conversation_id = private_messages.conversation_id and m.user_id = (select auth.uid())));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.chat_rooms, public.room_memberships,
  public.chat_messages, public.friend_requests, public.friendships, public.private_conversations,
  public.private_conversation_members, public.private_messages to anon, authenticated;
grant execute on function public.normalize_profile_fields() to anon, authenticated;
 and room_id <> upper(room_id);
insert into public.chat_rooms(room_id,created_by)
select distinct upper(m.room_id),null
from public.chat_messages m
where upper(m.room_id) ~ '^[A-Z0-9]{6}

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_not_self check (sender_id <> receiver_id)
);
create unique index if not exists friend_requests_one_pending_pair
  on public.friend_requests(sender_id, receiver_id) where status = 'pending';

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friendships_ordered_pair check (user_a < user_b),
  unique (user_a, user_b)
);

create table if not exists public.private_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint private_conversations_ordered_pair check (user_a < user_b),
  unique (user_a, user_b)
);

create table if not exists public.private_conversation_members (
  conversation_id uuid not null references public.private_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.private_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.private_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists private_messages_conversation_created_idx
  on public.private_messages(conversation_id, created_at);

-- The legacy profile trigger is replaced by the security migration.
create or replace function public.normalize_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  return new;
end;
$$;

alter table public.profiles enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.room_memberships enable row level security;
alter table public.chat_messages enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.private_conversations enable row level security;
alter table public.private_conversation_members enable row level security;
alter table public.private_messages enable row level security;

-- Deliberately broad legacy policies reproduce the old schema so the next
-- security migration can remove them and tests can prove that it did.
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles for select to authenticated using (true);
drop policy if exists chat_messages_select_by_room on public.chat_messages;
create policy chat_messages_select_by_room on public.chat_messages for select to anon, authenticated using (true);
drop policy if exists chat_messages_insert_public on public.chat_messages;
create policy chat_messages_insert_public on public.chat_messages for insert to anon, authenticated with check (true);
drop policy if exists chat_rooms_select_public on public.chat_rooms;
create policy chat_rooms_select_public on public.chat_rooms for select to anon, authenticated using (true);
drop policy if exists room_memberships_select_self on public.room_memberships;
create policy room_memberships_select_self on public.room_memberships for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists friend_requests_select_participant on public.friend_requests;
create policy friend_requests_select_participant on public.friend_requests for select to authenticated using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));
drop policy if exists friend_requests_insert_sender on public.friend_requests;
create policy friend_requests_insert_sender on public.friend_requests for insert to authenticated with check (sender_id = (select auth.uid()));
drop policy if exists friendships_select_member on public.friendships;
create policy friendships_select_member on public.friendships for select to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists friendships_delete_member on public.friendships;
create policy friendships_delete_member on public.friendships for delete to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists private_members_select_member on public.private_conversation_members;
create policy private_members_select_member on public.private_conversation_members for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists private_conversations_select_member on public.private_conversations;
create policy private_conversations_select_member on public.private_conversations for select to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists private_messages_select_member on public.private_messages;
create policy private_messages_select_member on public.private_messages for select to authenticated using (exists (select 1 from public.private_conversation_members m where m.conversation_id = private_messages.conversation_id and m.user_id = (select auth.uid())));
drop policy if exists private_messages_insert_member on public.private_messages;
create policy private_messages_insert_member on public.private_messages for insert to authenticated with check (sender_id = (select auth.uid()) and exists (select 1 from public.private_conversation_members m where m.conversation_id = private_messages.conversation_id and m.user_id = (select auth.uid())));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.chat_rooms, public.room_memberships,
  public.chat_messages, public.friend_requests, public.friendships, public.private_conversations,
  public.private_conversation_members, public.private_messages to anon, authenticated;
grant execute on function public.normalize_profile_fields() to anon, authenticated;

on conflict(room_id) do nothing;

alter table public.room_memberships
  add column if not exists joined_at timestamptz not null default now();
create index if not exists chat_messages_room_created_idx on public.chat_messages(room_id, created_at);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_not_self check (sender_id <> receiver_id)
);
create unique index if not exists friend_requests_one_pending_pair
  on public.friend_requests(sender_id, receiver_id) where status = 'pending';

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friendships_ordered_pair check (user_a < user_b),
  unique (user_a, user_b)
);

create table if not exists public.private_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint private_conversations_ordered_pair check (user_a < user_b),
  unique (user_a, user_b)
);

create table if not exists public.private_conversation_members (
  conversation_id uuid not null references public.private_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.private_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.private_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists private_messages_conversation_created_idx
  on public.private_messages(conversation_id, created_at);

-- The legacy profile trigger is replaced by the security migration.
create or replace function public.normalize_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  return new;
end;
$$;

alter table public.profiles enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.room_memberships enable row level security;
alter table public.chat_messages enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.private_conversations enable row level security;
alter table public.private_conversation_members enable row level security;
alter table public.private_messages enable row level security;

-- Deliberately broad legacy policies reproduce the old schema so the next
-- security migration can remove them and tests can prove that it did.
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles for select to authenticated using (true);
drop policy if exists chat_messages_select_by_room on public.chat_messages;
create policy chat_messages_select_by_room on public.chat_messages for select to anon, authenticated using (true);
drop policy if exists chat_messages_insert_public on public.chat_messages;
create policy chat_messages_insert_public on public.chat_messages for insert to anon, authenticated with check (true);
drop policy if exists chat_rooms_select_public on public.chat_rooms;
create policy chat_rooms_select_public on public.chat_rooms for select to anon, authenticated using (true);
drop policy if exists room_memberships_select_self on public.room_memberships;
create policy room_memberships_select_self on public.room_memberships for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists friend_requests_select_participant on public.friend_requests;
create policy friend_requests_select_participant on public.friend_requests for select to authenticated using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));
drop policy if exists friend_requests_insert_sender on public.friend_requests;
create policy friend_requests_insert_sender on public.friend_requests for insert to authenticated with check (sender_id = (select auth.uid()));
drop policy if exists friendships_select_member on public.friendships;
create policy friendships_select_member on public.friendships for select to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists friendships_delete_member on public.friendships;
create policy friendships_delete_member on public.friendships for delete to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists private_members_select_member on public.private_conversation_members;
create policy private_members_select_member on public.private_conversation_members for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists private_conversations_select_member on public.private_conversations;
create policy private_conversations_select_member on public.private_conversations for select to authenticated using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists private_messages_select_member on public.private_messages;
create policy private_messages_select_member on public.private_messages for select to authenticated using (exists (select 1 from public.private_conversation_members m where m.conversation_id = private_messages.conversation_id and m.user_id = (select auth.uid())));
drop policy if exists private_messages_insert_member on public.private_messages;
create policy private_messages_insert_member on public.private_messages for insert to authenticated with check (sender_id = (select auth.uid()) and exists (select 1 from public.private_conversation_members m where m.conversation_id = private_messages.conversation_id and m.user_id = (select auth.uid())));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.chat_rooms, public.room_memberships,
  public.chat_messages, public.friend_requests, public.friendships, public.private_conversations,
  public.private_conversation_members, public.private_messages to anon, authenticated;
grant execute on function public.normalize_profile_fields() to anon, authenticated;
