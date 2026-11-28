create extension if not exists pgtap with schema extensions;

begin;
select plan(28);

select has_table('public','user_blocks','block list table exists');
select has_table('public','notifications','in-app notifications table exists');
select has_table('public','room_channels','channel table exists');
select has_table('public','room_member_roles','room roles table exists');
select has_table('public','chat_message_attachments','room attachment metadata table exists');
select has_function('public','block_user','uuid','block RPC exists');
select has_function('public','create_room_channel','text, text, text','channel creation RPC exists');
select has_trigger('public','friend_requests','friend_requests_notify_activity','friend request notifications are generated');
select has_column('public','chat_messages','parent_message_id','room messages support thread replies');
select has_column('public','chat_messages','channel_id','room messages are assigned to channels');
select has_trigger('public','chat_messages','chat_messages_set_sender','sender identity trigger is attached');
select has_trigger('public','chat_messages','chat_messages_rate_limit','room message rate limit trigger is attached');
select has_trigger('public','private_messages','private_messages_rate_limit','private message rate limit trigger is attached');
select has_trigger('public','chat_messages','chat_messages_notify_activity','room notifications are generated');
select has_trigger('public','private_messages','private_messages_notify_activity','private message notifications are generated');
select ok(not has_table_privilege('anon','public.chat_messages','SELECT'),'anon role cannot read room messages directly');
select ok(not has_table_privilege('anon','public.chat_messages','INSERT'),'anon role cannot insert room messages directly');
select ok(not has_function_privilege('anon','public.create_chat_room(text,text)','EXECUTE'),'anon role cannot call room creation RPC');
select ok(has_function_privilege('authenticated','public.create_chat_room(text,text)','EXECUTE'),'authenticated sessions can create rooms through RPC');
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='private_member'),'legacy public membership oracle is unavailable');

-- Create disposable anonymous Auth identities. All data is rolled back at end.
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_anonymous)
values
 ('10000000-0000-4000-8000-000000000001','authenticated','authenticated',null,'',now(),
  '{"provider":"anonymous","providers":["anonymous"]}','{}',now(),now(),true),
 ('10000000-0000-4000-8000-000000000002','authenticated','authenticated',null,'',now(),
  '{"provider":"anonymous","providers":["anonymous"]}','{}',now(),now(),true),
 ('10000000-0000-4000-8000-000000000003','authenticated','authenticated',null,'',now(),
  '{"provider":"anonymous","providers":["anonymous"]}','{}',now(),now(),true);

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
select is(public.create_chat_room('TST001','Guest A'),'TST001','authenticated guest creates a room');
select is((public.create_room_channel('TST001','announcements','text')).slug,'announcements','room owner can create a text channel');
insert into public.chat_messages(room_id,sender_name,body) values('TST001','Forged name','hello from A');
select ok((select sender_id='10000000-0000-4000-8000-000000000001'
  and sender_name='Guest A' and channel_id is not null
  from public.chat_messages where room_id='TST001' limit 1),
  'message sender and default channel are assigned by database trigger');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
select is(public.join_chat_room('TST001','Guest B'),'TST001','second guest joins room');
select is((select count(*)::int from public.chat_messages where room_id='TST001'),1,
  'room member can read room history');
select is((select count(*)::int from public.notifications where user_id='10000000-0000-4000-8000-000000000002'),1,
  'room message creates a notification for another member');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}',true);
select is((select count(*)::int from public.chat_messages where room_id='TST001'),0,
  'non-member cannot read room history');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
select is(public.create_chat_room('TST002','Guest A'),'TST002','owner can create a second test room');
select throws_ok(
  $insert into public.chat_messages(room_id,sender_name,body,parent_message_id)
    select 'TST002','Forged','cross-room reply',id from public.chat_messages where room_id='TST001' limit 1$,
  'P0001',null,'cross-room thread replies are rejected'
);

select * from finish();
rollback;
