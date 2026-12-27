-- Incremental collaboration, moderation, and abuse controls.
-- Existing room/message/conversation rows are preserved. Direct writes remain
-- subject to RLS; privileged operations are narrow RPCs with explicit checks.

drop policy if exists chat_rooms_select_public on public.chat_rooms;
drop policy if exists chat_rooms_select_member on public.chat_rooms;
create policy chat_rooms_select_member on public.chat_rooms
for select to authenticated using (private.is_room_member(room_id));

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select on public.user_blocks to authenticated;
drop policy if exists user_blocks_select_self on public.user_blocks;
create policy user_blocks_select_self on public.user_blocks
for select to authenticated using (blocker_id = (select auth.uid()));

create or replace function private.users_blocked(p_user_a uuid, p_user_b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = p_user_a and b.blocked_id = p_user_b)
       or (b.blocker_id = p_user_b and b.blocked_id = p_user_a)
  );
$$;
revoke all on function private.users_blocked(uuid, uuid) from public, anon, authenticated;
-- Keep the pair-check helper private. Expose only a caller-bound predicate so
-- authenticated users cannot enumerate block relationships between other users.
create or replace function private.can_interact_with(p_other_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null
    and p_other_user_id is not null
    and (select auth.uid()) <> p_other_user_id
    and not private.users_blocked((select auth.uid()), p_other_user_id);
$$;
revoke all on function private.can_interact_with(uuid) from public, anon;

grant execute on function private.can_interact_with(uuid) to authenticated;

create or replace function private.reject_blocked_conversation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if private.users_blocked(new.user_a,new.user_b) then
    raise exception 'This conversation is unavailable';
  end if;
  return new;
end;
$$;
revoke all on function private.reject_blocked_conversation() from public, anon, authenticated;
drop trigger if exists private_conversations_reject_blocked on public.private_conversations;
create trigger private_conversations_reject_blocked
before insert on public.private_conversations
for each row execute function private.reject_blocked_conversation();


create or replace function private.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null
    and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
    and exists (
      select 1 from public.private_conversation_members m
      where m.conversation_id = p_conversation_id
        and m.user_id = (select auth.uid())
    )
    and not exists (
      select 1
      from public.private_conversation_members mine
      join public.private_conversation_members theirs
        on theirs.conversation_id = mine.conversation_id
      where mine.conversation_id = p_conversation_id
        and mine.user_id = (select auth.uid())
        and private.users_blocked(mine.user_id, theirs.user_id)
    );
$$;
revoke all on function private.is_conversation_member(uuid) from public, anon;
grant execute on function private.is_conversation_member(uuid) to authenticated;

create or replace function public.block_user(p_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null
     or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
     or p_user_id is null or p_user_id = v_user then
    raise exception 'Invalid user to block';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id and not is_anonymous) then
    raise exception 'User not found';
  end if;
  insert into public.user_blocks(blocker_id, blocked_id)
  values (v_user, p_user_id) on conflict do nothing;

  delete from public.friendships
  where user_a = least(v_user, p_user_id) and user_b = greatest(v_user, p_user_id);
  delete from public.friend_requests
  where (sender_id = v_user and receiver_id = p_user_id)
     or (sender_id = p_user_id and receiver_id = v_user);
end;
$$;

create or replace function public.unblock_user(p_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
     or p_user_id is null then raise exception 'Invalid user to unblock'; end if;
  delete from public.user_blocks
  where blocker_id = (select auth.uid()) and blocked_id = p_user_id;
end;
$$;
revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
grant execute on function public.block_user(uuid), public.unblock_user(uuid) to authenticated;

drop policy if exists friend_requests_insert_sender on public.friend_requests;
create policy friend_requests_insert_sender on public.friend_requests
for insert to authenticated with check (
  sender_id = (select auth.uid())
  and receiver_id <> (select auth.uid())
  and status = 'pending'
  and private.can_interact_with(receiver_id)
  and not exists (
    select 1 from public.friendships f
    where f.user_a = least(friend_requests.sender_id, friend_requests.receiver_id)
      and f.user_b = greatest(friend_requests.sender_id, friend_requests.receiver_id)
  )
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('room_message','private_message','mention','friend_request','system')),
  title text not null,
  body text not null default '',
  href text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists notifications_mark_read_own on public.notifications;
create policy notifications_mark_read_own on public.notifications
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
revoke insert, delete on public.notifications from anon, authenticated;

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_messages boolean not null default true,
  private_messages boolean not null default true,
  friend_requests boolean not null default true,
  mentions boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon, authenticated;
grant select, insert, update on public.notification_preferences to authenticated;
drop policy if exists notification_preferences_select_own on public.notification_preferences;
create policy notification_preferences_select_own on public.notification_preferences
for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists notification_preferences_insert_own on public.notification_preferences;
create policy notification_preferences_insert_own on public.notification_preferences
for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists notification_preferences_update_own on public.notification_preferences;
create policy notification_preferences_update_own on public.notification_preferences
for update to authenticated using (user_id=(select auth.uid()))
with check (user_id=(select auth.uid()));

create or replace function private.notify_chat_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'chat_messages' then
    insert into public.notifications(user_id, actor_id, kind, title, body, href)
    select rm.user_id, new.sender_id,
      case when position('@' || coalesce((select p.username from public.profiles p where p.id=rm.user_id), '') in new.body) > 0
             or position('@' || rm.display_name in new.body) > 0
        then 'mention' else 'room_message' end,
      case when position('@' || coalesce((select p.username from public.profiles p where p.id=rm.user_id), '') in new.body) > 0
             or position('@' || rm.display_name in new.body) > 0
        then 'You were mentioned' else 'New room message' end,
      left(new.sender_name || ': ' || new.body, 180),
      '/?room=' || new.room_id
    from public.room_memberships rm
    where rm.room_id = new.room_id
      and rm.user_id <> new.sender_id
      and not private.users_blocked(new.sender_id, rm.user_id)
      and coalesce((select case
        when position('@' || coalesce((select p.username from public.profiles p where p.id=rm.user_id), '') in new.body) > 0
          or position('@' || rm.display_name in new.body) > 0 then np.mentions
        else np.room_messages end
        from public.notification_preferences np where np.user_id=rm.user_id),true);
  elsif tg_table_name = 'private_messages' then
    insert into public.notifications(user_id, actor_id, kind, title, body, href)
    select m.user_id, new.sender_id, 'private_message', 'New private message',
      left(new.body, 180), '/?conversation=' || new.conversation_id::text
    from public.private_conversation_members m
    where m.conversation_id = new.conversation_id
      and m.user_id <> new.sender_id
      and not private.users_blocked(new.sender_id, m.user_id)
      and coalesce((select np.private_messages from public.notification_preferences np where np.user_id=m.user_id),true);
  end if;
  return new;
end;
$$;
revoke all on function private.notify_chat_activity() from public, anon, authenticated;
drop trigger if exists chat_messages_notify_activity on public.chat_messages;
create trigger chat_messages_notify_activity after insert on public.chat_messages
for each row execute function private.notify_chat_activity();
drop trigger if exists private_messages_notify_activity on public.private_messages;
create trigger private_messages_notify_activity after insert on public.private_messages
for each row execute function private.notify_chat_activity();

create or replace function private.notify_friend_request_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_actor_name text;
begin
  select p.display_name into v_actor_name from public.profiles p where p.id=new.sender_id;
  if tg_op='INSERT' and new.status='pending' then
    if coalesce((select np.friend_requests from public.notification_preferences np where np.user_id=new.receiver_id),true) then
      insert into public.notifications(user_id,actor_id,kind,title,body,href)
      values(new.receiver_id,new.sender_id,'friend_request','New friend request',
        coalesce(v_actor_name,'Someone') || ' sent you a friend request','/?view=requests');
    end if;
  elsif tg_op='UPDATE' and old.status='pending' and new.status='accepted' then
    if coalesce((select np.friend_requests from public.notification_preferences np where np.user_id=new.sender_id),true) then
      insert into public.notifications(user_id,actor_id,kind,title,body,href)
      values(new.sender_id,new.receiver_id,'friend_request','Friend request accepted',
        'Your friend request was accepted','/?view=friends');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_friend_request_activity() from public, anon, authenticated;
drop trigger if exists friend_requests_notify_activity on public.friend_requests;
create trigger friend_requests_notify_activity
after insert or update of status on public.friend_requests
for each row execute function private.notify_friend_request_activity();

create or replace function private.enforce_message_limits()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(btrim(new.body)) < 1 or char_length(new.body) > 2000 then
    raise exception 'Messages must contain 1 to 2000 characters';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  select count(*) into v_count from (
    select id from public.chat_messages
    where sender_id=v_user and created_at>now()-interval '10 seconds'
    union all
    select id from public.private_messages
    where sender_id=v_user and created_at>now()-interval '10 seconds'
  ) recent_messages;
  if v_count >= 8 then raise exception 'You are sending messages too quickly. Try again shortly.'; end if;
  return new;
end;
$$;
revoke all on function private.enforce_message_limits() from public, anon, authenticated;
drop trigger if exists chat_messages_rate_limit on public.chat_messages;
create trigger chat_messages_rate_limit before insert on public.chat_messages
for each row execute function private.enforce_message_limits();
drop trigger if exists private_messages_rate_limit on public.private_messages;
create trigger private_messages_rate_limit before insert on public.private_messages
for each row execute function private.enforce_message_limits();

-- Attach the previously missing sender identity trigger. The sender is derived
-- from the Auth session and room membership, never from client-supplied fields.
drop trigger if exists chat_messages_set_sender on public.chat_messages;
create trigger chat_messages_set_sender before insert on public.chat_messages
for each row execute function public.set_chat_message_sender();

-- Thread replies are stored as normal messages with a validated same-room parent.
alter table public.chat_messages
  add column if not exists parent_message_id uuid references public.chat_messages(id) on delete set null;
create index if not exists chat_messages_parent_idx on public.chat_messages(parent_message_id)
where parent_message_id is not null;
create or replace function private.validate_room_reply()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_parent_room text;
begin
  if new.parent_message_id is null then return new; end if;
  select room_id into v_parent_room from public.chat_messages where id = new.parent_message_id;
  if v_parent_room is null or v_parent_room <> new.room_id then
    raise exception 'A reply must belong to the same room as its parent message';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_room_reply() from public, anon, authenticated;
drop trigger if exists chat_messages_validate_reply on public.chat_messages;
create trigger chat_messages_validate_reply before insert or update of parent_message_id, room_id
on public.chat_messages for each row execute function private.validate_room_reply();

-- Message attachment metadata keeps storage objects private and tied to a room message.
create table if not exists public.chat_message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  room_id text not null references public.chat_rooms(room_id) on delete cascade,
  uploader_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  constraint chat_attachment_filename_length check (char_length(file_name) between 1 and 180)
);
create index if not exists chat_message_attachments_message_idx
  on public.chat_message_attachments(message_id);
alter table public.chat_message_attachments enable row level security;
revoke all on public.chat_message_attachments from anon, authenticated;
grant select, insert, delete on public.chat_message_attachments to authenticated;
drop policy if exists chat_attachments_metadata_select_member on public.chat_message_attachments;
create policy chat_attachments_metadata_select_member on public.chat_message_attachments
for select to authenticated using (private.is_room_member(room_id));
drop policy if exists chat_attachments_metadata_insert_sender on public.chat_message_attachments;
create policy chat_attachments_metadata_insert_sender on public.chat_message_attachments
for insert to authenticated with check (
  uploader_id=(select auth.uid())
  and exists(select 1 from public.room_memberships rm where rm.room_id=chat_message_attachments.room_id and rm.user_id=(select auth.uid()))
  and exists(select 1 from public.chat_messages m where m.id=chat_message_attachments.message_id
    and m.room_id=chat_message_attachments.room_id and m.sender_id=(select auth.uid()))
);
drop policy if exists chat_attachments_metadata_delete_owner on public.chat_message_attachments;
create policy chat_attachments_metadata_delete_owner on public.chat_message_attachments
for delete to authenticated using (uploader_id=(select auth.uid()));

-- Private attachment bucket: objects are namespaced by room and uploader.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('chat-attachments','chat-attachments',false,10485760,
  array['image/jpeg','image/png','image/webp','application/pdf','text/plain'])
on conflict (id) do update set public=false,file_size_limit=10485760,
  allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists chat_attachments_select_room_member on storage.objects;
create policy chat_attachments_select_room_member on storage.objects
for select to authenticated using (
  bucket_id='chat-attachments'
  and exists (
    select 1 from public.room_memberships rm
    where rm.room_id = (storage.foldername(name))[1]
      and rm.user_id = (select auth.uid())
  )
);
drop policy if exists chat_attachments_insert_room_member on storage.objects;
create policy chat_attachments_insert_room_member on storage.objects
for insert to authenticated with check (
  bucket_id='chat-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1 from public.room_memberships rm
    where rm.room_id = (storage.foldername(name))[1]
      and rm.user_id = (select auth.uid())
  )
);
drop policy if exists chat_attachments_delete_own on storage.objects;
create policy chat_attachments_delete_own on storage.objects
for delete to authenticated using (
  bucket_id='chat-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

-- Room presence uses authenticated, room-scoped rows with short-lived heartbeats.
-- This avoids granting clients access to the Realtime system schema.
create table if not exists public.room_read_states (
  room_id text not null references public.chat_rooms(room_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(room_id,user_id)
);
alter table public.room_read_states enable row level security;
revoke all on public.room_read_states from anon, authenticated;
grant select,insert,update on public.room_read_states to authenticated;
drop policy if exists room_read_states_select_self on public.room_read_states;
create policy room_read_states_select_self on public.room_read_states
for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists room_read_states_insert_self on public.room_read_states;
create policy room_read_states_insert_self on public.room_read_states
for insert to authenticated with check (
  user_id=(select auth.uid())
  and exists(select 1 from public.room_memberships rm where rm.room_id=room_read_states.room_id and rm.user_id=(select auth.uid()))
);
drop policy if exists room_read_states_update_self on public.room_read_states;
create policy room_read_states_update_self on public.room_read_states
for update to authenticated using (
  user_id=(select auth.uid())
  and exists(select 1 from public.room_memberships rm where rm.room_id=room_read_states.room_id and rm.user_id=(select auth.uid()))
) with check (
  user_id=(select auth.uid())
  and exists(select 1 from public.room_memberships rm where rm.room_id=room_read_states.room_id and rm.user_id=(select auth.uid()))
);

create table if not exists public.room_presence (
  room_id text not null references public.chat_rooms(room_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  last_seen timestamptz not null default now(),
  primary key(room_id,user_id),
  constraint room_presence_display_name_length check (char_length(btrim(display_name)) between 1 and 80)
);
create index if not exists room_presence_recent_idx on public.room_presence(room_id,last_seen desc);
alter table public.room_presence enable row level security;
revoke all on public.room_presence from anon, authenticated;
grant select,insert,update,delete on public.room_presence to authenticated;
drop policy if exists room_presence_select_member on public.room_presence;
create policy room_presence_select_member on public.room_presence
for select to authenticated using (private.is_room_member(room_id));
drop policy if exists room_presence_insert_self on public.room_presence;
create policy room_presence_insert_self on public.room_presence
for insert to authenticated with check (
  user_id=(select auth.uid())
  and exists(select 1 from public.room_memberships rm where rm.room_id=room_presence.room_id and rm.user_id=(select auth.uid()))
);
drop policy if exists room_presence_update_self on public.room_presence;
create policy room_presence_update_self on public.room_presence
for update to authenticated using (
  user_id=(select auth.uid())
  and exists(select 1 from public.room_memberships rm where rm.room_id=room_presence.room_id and rm.user_id=(select auth.uid()))
) with check (
  user_id=(select auth.uid())
  and exists(select 1 from public.room_memberships rm where rm.room_id=room_presence.room_id and rm.user_id=(select auth.uid()))
);
drop policy if exists room_presence_delete_self on public.room_presence;
create policy room_presence_delete_self on public.room_presence
for delete to authenticated using (user_id=(select auth.uid()));

create or replace function public.prune_room_presence(p_room_id text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.room_memberships rm
    where rm.room_id=p_room_id and rm.user_id=(select auth.uid())
  ) then raise exception 'Room membership required'; end if;
  delete from public.room_presence
  where room_id=p_room_id and last_seen < now()-interval '2 minutes';
end;
$$;
revoke all on function public.prune_room_presence(text) from public, anon;
grant execute on function public.prune_room_presence(text) to authenticated;


-- Room channels and a small fixed role model. The existing UI continues to use
-- the default #general channel until channel management controls are enabled.
create table if not exists public.room_channels (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.chat_rooms(room_id) on delete cascade,
  name text not null,
  slug text not null,
  channel_type text not null default 'text' check (channel_type in ('text','voice','stage')),
  position integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(room_id, slug),
  constraint room_channels_name_length check (char_length(btrim(name)) between 1 and 40),
  constraint room_channels_slug_format check (slug ~ '^[a-z0-9-]{1,40}' and char_length(slug) between 1 and 40)
);
create index if not exists room_channels_room_position_idx on public.room_channels(room_id, position);
alter table public.room_channels enable row level security;
revoke all on public.room_channels from anon, authenticated;
grant select on public.room_channels to authenticated;
drop policy if exists room_channels_select_member on public.room_channels;
create policy room_channels_select_member on public.room_channels
for select to authenticated using (private.is_room_member(room_id));

create table if not exists public.room_member_roles (
  room_id text not null references public.chat_rooms(room_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(room_id,user_id)
);
alter table public.room_member_roles enable row level security;
revoke all on public.room_member_roles from anon, authenticated;
grant select on public.room_member_roles to authenticated;
drop policy if exists room_member_roles_select_member on public.room_member_roles;
create policy room_member_roles_select_member on public.room_member_roles
for select to authenticated using (private.is_room_member(room_id));

drop policy if exists chat_attachments_metadata_delete_moderator on public.chat_message_attachments;
create policy chat_attachments_metadata_delete_moderator on public.chat_message_attachments
for delete to authenticated using (
  exists(select 1 from public.room_member_roles rr
    where rr.room_id=chat_message_attachments.room_id and rr.user_id=(select auth.uid())
      and rr.role in ('owner','moderator'))
);
drop policy if exists chat_attachments_delete_moderator on storage.objects;
create policy chat_attachments_delete_moderator on storage.objects
for delete to authenticated using (
  bucket_id='chat-attachments'
  and exists(select 1 from public.room_member_roles rr
    where rr.room_id=(storage.foldername(name))[1]
      and rr.user_id=(select auth.uid()) and rr.role in ('owner','moderator'))
);

insert into public.room_channels(room_id,name,slug,channel_type,position,created_by)
select r.room_id,'general','general','text',0,r.created_by
from public.chat_rooms r
on conflict(room_id,slug) do nothing;
insert into public.room_member_roles(room_id,user_id,role,assigned_by)
select r.room_id,r.created_by,'owner',r.created_by from public.chat_rooms r
where r.created_by is not null
on conflict(room_id,user_id) do nothing;

alter table public.chat_messages
  add column if not exists channel_id uuid references public.room_channels(id) on delete set null;
update public.chat_messages m set channel_id=c.id
from public.room_channels c
where c.room_id=m.room_id and c.slug='general' and m.channel_id is null;
create index if not exists chat_messages_channel_created_idx
  on public.chat_messages(channel_id,created_at);

create or replace function public.create_room_channel(
  p_room_id text, p_name text, p_channel_type text default 'text'
)
returns public.room_channels
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_slug text; v_row public.room_channels;
begin
  if v_user is null or p_channel_type not in ('text','voice','stage') then
    raise exception 'Invalid channel request';
  end if;
  if not exists (
    select 1 from public.room_member_roles rr
    where rr.room_id=p_room_id and rr.user_id=v_user and rr.role in ('owner','moderator')
  ) then raise exception 'Only room moderators can create channels'; end if;
  v_slug := trim(both '-' from regexp_replace(lower(btrim(p_name)), '[^a-z0-9]+', '-', 'g'));
  if char_length(v_slug) not between 1 and 40 then raise exception 'Channel name must be 1 to 40 characters'; end if;
  insert into public.room_channels(room_id,name,slug,channel_type,position,created_by)
  values(p_room_id,left(btrim(p_name),40),v_slug,p_channel_type,
    coalesce((select max(position)+1 from public.room_channels where room_id=p_room_id),1),v_user)
  returning * into v_row;
  return v_row;
end;
$$;
revoke all on function public.create_room_channel(text,text,text) from public, anon;
grant execute on function public.create_room_channel(text,text,text) to authenticated;

create or replace function public.set_room_member_role(p_room_id text,p_user_id uuid,p_role text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_role not in ('moderator','member') or p_user_id is null
    or not exists(select 1 from public.room_member_roles rr
      where rr.room_id=p_room_id and rr.user_id=(select auth.uid()) and rr.role='owner') then
    raise exception 'Only the room owner can assign moderator/member roles';
  end if;
  if not exists(select 1 from public.room_memberships rm
    where rm.room_id=p_room_id and rm.user_id=p_user_id) then
    raise exception 'User is not a member of this room';
  end if;
  if exists(select 1 from public.room_member_roles rr
    where rr.room_id=p_room_id and rr.user_id=p_user_id and rr.role='owner') then
    raise exception 'The room owner role cannot be changed';
  end if;
  insert into public.room_member_roles(room_id,user_id,role,assigned_by)
  values(p_room_id,p_user_id,p_role,(select auth.uid()))
  on conflict(room_id,user_id) do update set role=excluded.role,assigned_by=excluded.assigned_by;
end;
$$;
revoke all on function public.set_room_member_role(text,uuid,text) from public, anon;
grant execute on function public.set_room_member_role(text,uuid,text) to authenticated;

create or replace function public.create_chat_room(p_room_id text,p_display_name text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_code text := upper(p_room_id);
  v_name text;
  v_is_anonymous boolean := coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean,false);
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(v_code) <> 6 or v_code !~ '^[A-Z0-9]{6}' then raise exception 'Room code must be six characters'; end if;
  if v_is_anonymous then v_name:=left(btrim(coalesce(p_display_name,'')),24);
  else
    select left(btrim(coalesce(p.display_name,'Member')),24) into v_name
    from public.profiles p where p.id=v_user;
    v_name:=coalesce(v_name,'Member');
  end if;
  if char_length(v_name)<1 then raise exception 'Enter a guest display name'; end if;
  insert into public.chat_rooms(room_id,created_by) values(v_code,v_user);
  insert into public.room_memberships(room_id,user_id,display_name) values(v_code,v_user,v_name);
  insert into public.room_channels(room_id,name,slug,channel_type,position,created_by)
    values(v_code,'general','general','text',0,v_user);
  insert into public.room_member_roles(room_id,user_id,role,assigned_by)
    values(v_code,v_user,'owner',v_user);
  return v_code;
end;
$$;

create or replace function public.join_chat_room(p_room_id text,p_display_name text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_code text := upper(p_room_id);
  v_name text;
  v_creator uuid;
  v_is_anonymous boolean := coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean,false);
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(v_code) <> 6 or v_code !~ '^[A-Z0-9]{6}' then raise exception 'Room code must be six characters'; end if;
  if not exists(select 1 from public.chat_rooms r where r.room_id=v_code) then
    raise exception 'Room not found';
  end if;
  -- The first authenticated member to rejoin a legacy room claims its owner role.
  update public.chat_rooms set created_by=v_user where room_id=v_code and created_by is null;
  select created_by into v_creator from public.chat_rooms where room_id=v_code;
  if v_is_anonymous then v_name:=left(btrim(coalesce(p_display_name,'')),24);
  else
    select left(btrim(coalesce(p.display_name,'Member')),24) into v_name
    from public.profiles p where p.id=v_user;
    v_name:=coalesce(v_name,'Member');
  end if;
  if char_length(v_name)<1 then raise exception 'Enter a guest display name'; end if;
  insert into public.room_memberships(room_id,user_id,display_name)
  values(v_code,v_user,v_name)
  on conflict(room_id,user_id) do update set display_name=excluded.display_name;
  insert into public.room_member_roles(room_id,user_id,role,assigned_by)
  values(v_code,v_user,case when v_creator=v_user then 'owner' else 'member' end,v_user)
  on conflict(room_id,user_id) do nothing;
  insert into public.room_channels(room_id,name,slug,channel_type,position,created_by)
  values(v_code,'general','general','text',0,null) on conflict(room_id,slug) do nothing;
  return v_code;
end;
$$;
revoke all on function public.create_chat_room(text,text), public.join_chat_room(text,text) from public, anon;
grant execute on function public.create_chat_room(text,text), public.join_chat_room(text,text) to authenticated;

create or replace function public.set_chat_message_sender()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_name text; v_channel uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select m.display_name into v_name from public.room_memberships m
  where m.room_id=new.room_id and m.user_id=v_user;
  if v_name is null then raise exception 'Join this room before sending messages'; end if;
  if new.channel_id is null then
    select c.id into v_channel from public.room_channels c
    where c.room_id=new.room_id and c.slug='general';
    new.channel_id:=v_channel;
  elsif not exists(select 1 from public.room_channels c where c.id=new.channel_id and c.room_id=new.room_id) then
    raise exception 'Channel does not belong to this room';
  end if;
  new.sender_id:=v_user;
  new.sender_name:=v_name;
  return new;
end;
$$;
revoke all on function public.set_chat_message_sender() from public, anon, authenticated;

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='room_channels') then
    alter publication supabase_realtime add table public.room_channels;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_message_attachments') then
    alter publication supabase_realtime add table public.chat_message_attachments;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='room_presence') then
    alter publication supabase_realtime add table public.room_presence;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='room_read_states') then
    alter publication supabase_realtime add table public.room_read_states;
  end if;
end $$;
