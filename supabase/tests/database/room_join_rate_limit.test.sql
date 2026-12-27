create extension if not exists pgtap with schema extensions;

begin;
select plan(7);

select has_table('private', 'room_join_rate_limits', 'private room-join rate-limit table exists');
select ok(not has_table_privilege('authenticated', 'private.room_join_rate_limits', 'SELECT'),
  'clients cannot inspect the private room-join rate-limit counters');

insert into auth.users(id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_anonymous)
values (
  'a9000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'join-limit@example.test', '', now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), false
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"a9000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is(public.create_chat_room('JNR001', null), 'JNR001',
  'authenticated user can create a room before join attempts');

select is(
  (select count(*)::int
   from generate_series(1,20) as attempts(n)
   where public.join_chat_room('ZZZ999', null) is null),
  20,
  'unknown room-code probes return a neutral result and are counted'
);

select is(public.join_chat_room('JNR001', null), null::text,
  'the 21st join attempt inside one minute is throttled');

reset role;
update private.room_join_rate_limits
set window_started_at=now()-interval '61 seconds', attempt_count=20
where user_id='a9000000-0000-4000-8000-000000000001';

set local role authenticated;
select is(public.join_chat_room('JNR001', null), 'JNR001',
  'room joining is allowed again after the rate-limit window');

reset role;
select is(
  (select attempt_count from private.room_join_rate_limits
   where user_id='a9000000-0000-4000-8000-000000000001'),
  1,
  'the attempt counter resets atomically after the window expires'
);

rollback;
