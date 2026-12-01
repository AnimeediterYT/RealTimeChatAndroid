create extension if not exists pgtap with schema extensions;

begin;
select plan(24);

select has_table('public','cosmetic_catalog','cosmetic catalogue exists');
select has_table('public','user_cosmetic_inventory','per-account cosmetic inventory exists');
select has_table('public','user_cosmetic_equipment','per-slot cosmetic equipment exists');
select is((select count(*)::int from public.cosmetic_catalog),125,'catalogue contains all 125 cosmetics');
select is((select count(*)::int from public.cosmetic_catalog where is_free),125,'all QA cosmetics are free');
select is((select count(*)::int from public.cosmetic_catalog where category='bundles'),25,'catalogue contains 25 bundles');
select ok(not has_table_privilege('anon','public.user_cosmetic_inventory','SELECT'),'anon role cannot read cosmetic inventories');
select ok(not has_table_privilege('anon','public.user_cosmetic_inventory','INSERT'),'anon role cannot add cosmetics');
select ok(not has_table_privilege('anon','public.user_cosmetic_equipment','SELECT'),'anon role cannot read equipped cosmetics directly');
select ok(has_table_privilege('authenticated','public.user_cosmetic_equipment','SELECT'),'authenticated users can read equipped cosmetics for profile display');

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_anonymous)
values
 ('10000000-0000-4000-8000-000000000014','authenticated','authenticated','cosmetic-a@example.test','test',now(),
  '{"provider":"email","providers":["email"]}','{"username":"cosmetic_a","display_name":"Cosmetic A"}',now(),now(),false),
 ('10000000-0000-4000-8000-000000000015','authenticated','authenticated','cosmetic-b@example.test','test',now(),
  '{"provider":"email","providers":["email"]}','{"username":"cosmetic_b","display_name":"Cosmetic B"}',now(),now(),false);

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000014',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000014","role":"authenticated","is_anonymous":false}',true);
select lives_ok(
  $$insert into public.user_cosmetic_inventory(user_id,cosmetic_id)
    values('10000000-0000-4000-8000-000000000014','profile-effect-01')$$,
  'registered user can collect a free cosmetic for their own account');
select is((select count(*)::int from public.user_cosmetic_inventory),1,'owner can read their own cosmetic inventory');
select lives_ok(
  $profile_effect$update public.profiles set display_name_effect='holographic'
    where id='10000000-0000-4000-8000-000000000014'$profile_effect$,
  'registered user can save the holographic profile name effect');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000015',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000015","role":"authenticated","is_anonymous":false}',true);
select is((select count(*)::int from public.user_cosmetic_inventory),0,'another account cannot read someone else''s inventory');
select lives_ok(
  $$select count(*) from public.user_cosmetic_equipment$$,
  'registered users can read equipped cosmetics to render other profiles');
select throws_ok(
  $$insert into public.user_cosmetic_equipment(user_id,slot,cosmetic_id)
    values('10000000-0000-4000-8000-000000000015','profile-frames','profile-frame-01')$$,
  '42501',null,'user cannot equip a cosmetic they do not own');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000014',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000014","role":"authenticated","is_anonymous":false}',true);
select lives_ok(
  $$insert into public.user_cosmetic_equipment(user_id,slot,cosmetic_id)
    values('10000000-0000-4000-8000-000000000014','profile-effects','profile-effect-01')$$,
  'owner can equip a cosmetic they own');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000015',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000015","role":"authenticated","is_anonymous":false}',true);
select is((select count(*)::int from public.user_cosmetic_equipment),1,'other profile equipment is visible without exposing inventory');
select lives_ok(
  $$update public.user_cosmetic_equipment set cosmetic_id='profile-effect-02'
    where user_id='10000000-0000-4000-8000-000000000014'$$,
  'other account update attempt is safely filtered by row-level security');
select is((select cosmetic_id from public.user_cosmetic_equipment
  where user_id='10000000-0000-4000-8000-000000000014'),'profile-effect-01',
  'other account cannot change equipped cosmetics');
select lives_ok(
  $$delete from public.user_cosmetic_equipment
    where user_id='10000000-0000-4000-8000-000000000014'$$,
  'other account delete attempt is safely filtered by row-level security');
select is((select count(*)::int from public.user_cosmetic_equipment
  where user_id='10000000-0000-4000-8000-000000000014'),1,
  'other account cannot remove equipped cosmetics');

reset role;
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_anonymous)
values ('10000000-0000-4000-8000-000000000016','authenticated','authenticated',null,'',now(),
  '{"provider":"anonymous","providers":["anonymous"]}','{}',now(),now(),true);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000016',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000016","role":"authenticated","is_anonymous":true}',true);
select throws_ok(
  $$insert into public.user_cosmetic_inventory(user_id,cosmetic_id)
    values('10000000-0000-4000-8000-000000000016','avatar-decoration-01')$$,
  '42501',null,'anonymous Auth users cannot collect cosmetics');
select throws_ok(
  $$insert into public.user_cosmetic_equipment(user_id,slot,cosmetic_id)
    values('10000000-0000-4000-8000-000000000016','avatar-decorations','avatar-decoration-01')$$,
  '42501',null,'anonymous Auth users cannot equip cosmetics');

select * from finish();
rollback;
