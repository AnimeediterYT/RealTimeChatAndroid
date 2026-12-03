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
-- CLI migrations, which run as postgres.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;

-- New PostgreSQL functions are executable by PUBLIC unless the global default
-- is revoked. Keep new RPCs private until a migration explicitly grants them.
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, service_role;
alter default privileges for role postgres
  revoke execute on functions from public, anon, authenticated, service_role;
