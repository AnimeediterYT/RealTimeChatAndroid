-- Expand public profile identity fields to match the profile editor.
alter table public.profiles
  add column if not exists pronouns text not null default '',
  add column if not exists custom_status text not null default '',
  add column if not exists status_emoji text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname='profiles_pronouns_length' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_pronouns_length check (char_length(pronouns) <= 40);
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_custom_status_length' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_custom_status_length check (char_length(custom_status) <= 128);
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_status_emoji_length' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_status_emoji_length check (char_length(status_emoji) <= 8);
  end if;
end $$;

grant select (pronouns, custom_status, status_emoji)
  on public.profiles to authenticated;
grant insert (pronouns, custom_status, status_emoji)
  on public.profiles to authenticated;
grant update (pronouns, custom_status, status_emoji)
  on public.profiles to authenticated;

drop view if exists public.public_profiles;
create view public.public_profiles
with (security_barrier=true,security_invoker=true)
as
select p.id,p.username,p.display_name,p.bio,p.avatar_url,
       p.profile_banner_url,p.profile_primary_color,p.profile_accent_color,
       p.display_name_font,p.display_name_effect,
       p.pronouns,p.custom_status,p.status_emoji
from public.profiles p
where coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false)=false;

revoke all on public.public_profiles from public,anon;
grant select on public.public_profiles to authenticated;
