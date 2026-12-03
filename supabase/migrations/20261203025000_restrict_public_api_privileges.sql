-- Tighten residual grants left by the legacy bootstrap.
-- RLS does not protect TRUNCATE, REFERENCES, or TRIGGER privileges.
-- Anonymous Auth sessions use the authenticated database role; the anon role
-- does not need direct write access to application tables.
revoke all privileges on all tables in schema public from anon;
grant select on table public.cosmetic_catalog to anon;

revoke truncate, references, trigger
  on all tables in schema public
  from authenticated;

revoke all privileges on all sequences in schema public from anon;

-- Prevent the same over-broad grants from being reintroduced by future
-- migrations, regardless of whether they run as postgres or supabase_admin.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;

alter default privileges for role supabase_admin in schema public
  revoke all on tables from anon;
alter default privileges for role supabase_admin in schema public
  revoke all on sequences from anon;
alter default privileges for role supabase_admin in schema public
  revoke truncate, references, trigger on tables from authenticated;
