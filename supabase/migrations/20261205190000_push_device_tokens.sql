-- Store one FCM registration token per signed-in account and device.
-- Tokens are scoped to their owner; clients cannot read or manage another user's tokens.
create table if not exists public.push_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null check (length(btrim(token)) between 20 and 4096),
  platform text not null check (platform = 'android'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, token)
);

alter table public.push_devices enable row level security;

revoke all on table public.push_devices from public, anon, authenticated;
grant select, insert, update, delete on table public.push_devices to authenticated, service_role;

drop policy if exists push_devices_select_own on public.push_devices;
create policy push_devices_select_own
  on public.push_devices for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists push_devices_insert_own on public.push_devices;
create policy push_devices_insert_own
  on public.push_devices for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists push_devices_update_own on public.push_devices;
create policy push_devices_update_own
  on public.push_devices for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists push_devices_delete_own on public.push_devices;
create policy push_devices_delete_own
  on public.push_devices for delete to authenticated
  using (user_id = (select auth.uid()));
