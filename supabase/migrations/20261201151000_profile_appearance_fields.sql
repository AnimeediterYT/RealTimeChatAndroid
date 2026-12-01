-- Public profile appearance is stored on profiles so other members see the same look.
alter table public.profiles
  add column if not exists profile_banner_url text,
  add column if not exists profile_primary_color text not null default '#5865f2',
  add column if not exists profile_accent_color text not null default '#bca7ff',
  add column if not exists display_name_font text not null default 'default',
  add column if not exists display_name_effect text not null default 'none';

do $$
begin
  if not exists (select 1 from pg_constraint where conname='profiles_primary_color_format' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_primary_color_format check (profile_primary_color ~ '^#[0-9A-Fa-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_accent_color_format' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_accent_color_format check (profile_accent_color ~ '^#[0-9A-Fa-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_display_name_font_allowed' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_display_name_font_allowed check (display_name_font in ('default','serif','mono','rounded'));
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_display_name_effect_allowed' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_display_name_effect_allowed check (display_name_effect in ('none','glow','gradient','outline'));
  end if;
end $$;

grant select (profile_banner_url,profile_primary_color,profile_accent_color,display_name_font,display_name_effect)
  on public.profiles to authenticated;
grant insert (profile_banner_url,profile_primary_color,profile_accent_color,display_name_font,display_name_effect)
  on public.profiles to authenticated;
grant update (profile_banner_url,profile_primary_color,profile_accent_color,display_name_font,display_name_effect)
  on public.profiles to authenticated;

drop view if exists public.public_profiles;
create view public.public_profiles
with (security_barrier=true,security_invoker=true)
as
select p.id,p.username,p.display_name,p.bio,p.avatar_url,
       p.profile_banner_url,p.profile_primary_color,p.profile_accent_color,
       p.display_name_font,p.display_name_effect
from public.profiles p
where coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false)=false;

revoke all on public.public_profiles from public,anon;
grant select on public.public_profiles to authenticated;
