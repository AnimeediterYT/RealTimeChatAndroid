create extension if not exists pgtap with schema extensions;

begin;
select plan(11);

select has_table('public', 'push_devices', 'FCM device token table exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.push_devices'::regclass),
  'push device tokens have row-level security enabled'
);
select ok(not has_table_privilege('anon', 'public.push_devices', 'SELECT'),
  'anonymous clients cannot read FCM tokens');
select ok(has_table_privilege('authenticated', 'public.push_devices', 'SELECT'),
  'authenticated clients have scoped token read access');
select ok(has_table_privilege('authenticated', 'public.push_devices', 'INSERT'),
  'authenticated clients can register their own devices');
select ok(has_table_privilege('authenticated', 'public.push_devices', 'UPDATE'),
  'authenticated clients can refresh their own device tokens');
select ok(has_table_privilege('authenticated', 'public.push_devices', 'DELETE'),
  'authenticated clients can remove their own device tokens');
select ok(has_table_privilege('service_role', 'public.push_devices', 'SELECT'),
  'the server sender can read device tokens without exposing them to clients');

insert into auth.users(id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_anonymous)
values
  ('20000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'push-a@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), false),
  ('20000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'push-b@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), false);

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.push_devices(user_id, token, platform)
values ('20000000-0000-4000-8000-000000000001', 'fcm-test-token-user-a-000000000000', 'android');
select is((select count(*)::int from public.push_devices), 1,
  'a signed-in user can register and read their own token');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.push_devices), 0,
  'a different user cannot see another account token');
select throws_ok(
  $$insert into public.push_devices(user_id, token, platform)
    values ('20000000-0000-4000-8000-000000000001', 'fcm-test-token-user-b-000000000000', 'android')$$,
  '42501', null,
  'a user cannot register a token under another account'
);

rollback;
