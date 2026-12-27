-- Rate-limit room-code discovery and make unknown/blocked joins indistinguishable.
-- A caller gets at most 20 join attempts per rolling minute.
create table if not exists private.room_join_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  attempt_count integer not null default 0 check (attempt_count >= 0)
);

revoke all on table private.room_join_rate_limits from public, anon, authenticated, service_role;

create or replace function public.join_chat_room(p_room_id text,p_display_name text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_code text := upper(coalesce(p_room_id,''));
  v_name text;
  v_creator uuid;
  v_is_anonymous boolean := coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean,false);
  v_attempts integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  -- ON CONFLICT serializes concurrent attempts for the same account.
  insert into private.room_join_rate_limits(user_id,window_started_at,attempt_count)
  values(v_user,now(),1)
  on conflict(user_id) do update set
    window_started_at = case
      when private.room_join_rate_limits.window_started_at <= now()-interval '1 minute' then now()
      else private.room_join_rate_limits.window_started_at
    end,
    attempt_count = case
      when private.room_join_rate_limits.window_started_at <= now()-interval '1 minute' then 1
      else private.room_join_rate_limits.attempt_count + 1
    end
  returning attempt_count into v_attempts;

  if v_attempts > 20 then return null; end if;
  if char_length(v_code) <> 6 or v_code !~ '^[A-Z0-9]{6}$' then return null; end if;
  if not exists(select 1 from public.chat_rooms r where r.room_id=v_code) then return null; end if;

  -- Guest names belong to room membership, not profiles.
  if v_is_anonymous then v_name:=left(btrim(coalesce(p_display_name,'')),24);
  else
    select left(btrim(coalesce(p.display_name,'Member')),24) into v_name
    from public.profiles p where p.id=v_user;
    v_name:=coalesce(v_name,'Member');
  end if;
  if char_length(v_name)<1 then return null; end if;

  -- The first authenticated member to rejoin a legacy room claims its owner role.
  update public.chat_rooms set created_by=v_user where room_id=v_code and created_by is null;
  select created_by into v_creator from public.chat_rooms where room_id=v_code;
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

revoke all on function public.join_chat_room(text,text) from public, anon;
grant execute on function public.join_chat_room(text,text) to authenticated;
