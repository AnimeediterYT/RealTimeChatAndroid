-- Permit the additional visual name treatments without changing existing profile values.
alter table public.profiles
  drop constraint if exists profiles_display_name_effect_allowed;

alter table public.profiles
  add constraint profiles_display_name_effect_allowed
  check (display_name_effect in ('none','glow','gradient','outline','neon','shimmer','pulse','holographic'));
