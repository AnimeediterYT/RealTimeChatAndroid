create extension if not exists pgtap with schema extensions;

begin;
select plan(67);

select ok(not has_table_privilege('authenticated','public.chat_messages','TRUNCATE'),
  'authenticated users cannot truncate room messages outside row-level security');
select ok(not has_table_privilege('authenticated','public.chat_rooms','TRUNCATE'),
  'authenticated users cannot truncate rooms outside row-level security');
select ok(not has_table_privilege('authenticated','public.private_messages','TRUNCATE'),
  'authenticated users cannot truncate private messages outside row-level security');
select ok(not has_table_privilege('authenticated','public.chat_messages','TRIGGER'),
  'authenticated users cannot create triggers on room messages');
select ok(not has_table_privilege('authenticated','public.chat_messages','REFERENCES'),
  'authenticated users cannot add foreign keys to room messages');

create table public._bubble_privilege_default_probe(id integer);
select ok(not has_table_privilege('anon','public._bubble_privilege_default_probe','SELECT'),
  'new public tables do not grant direct anonymous access by default');
select ok(not has_table_privilege('authenticated','public._bubble_privilege_default_probe','TRUNCATE'),
  'new public tables do not grant truncate privileges by default');
drop table public._bubble_privilege_default_probe;

create function public._bubble_privilege_default_function_probe()
returns integer
language sql
immutable
as 'select 1';
select ok(not has_function_privilege('anon','public._bubble_privilege_default_function_probe()','EXECUTE'),
  'new public functions are not executable by anonymous clients by default');
select ok(not has_function_privilege('authenticated','public._bubble_privilege_default_function_probe()','EXECUTE'),
  'new public functions are not executable by signed-in clients by default');
select ok(not has_function_privilege('service_role','public._bubble_privilege_default_function_probe()','EXECUTE'),
  'new public functions require explicit service-role grants');
drop function public._bubble_privilege_default_function_probe();

select ok(not exists (
  select 1
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public'
    and p.prosecdef
    and has_function_privilege('anon',p.oid,'EXECUTE')
), 'public SECURITY DEFINER functions are not executable by anonymous clients');

select has_table('public','user_blocks','block list table exists');
select has_table('public','notifications','in-app notifications table exists');
select has_table('public','notification_preferences','per-account notification preferences table exists');
select has_table('public','room_presence','room presence heartbeat table exists');
select has_table('public','room_read_states','cross-device room read receipt table exists');
select has_function('public','prune_room_presence',ARRAY['text'],'room presence cleanup RPC exists');
select has_table('public','room_channels','channel table exists');
select has_table('public','room_member_roles','room roles table exists');
select has_table('public','chat_message_attachments','room attachment metadata table exists');
select has_function('public','block_user',ARRAY['uuid'],'block RPC exists');
select has_function('public','create_room_channel',ARRAY['text','text','text'],'channel creation RPC exists');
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
insert into public.room_presence(room_id,user_id,display_name,last_seen)
values('TST001','10000000-0000-4000-8000-000000000001','Guest A',now());insert into public.room_read_states(room_id,user_id,last_read_at)
values('TST001','10000000-0000-4000-8000-000000000001',now());
select is((public.create_room_channel('TST001','announcements','text')).slug,'announcements','room owner can create a text channel');
select throws_ok('select public.set_room_member_role(''TST001'',''10000000-0000-4000-8000-000000000001'',''member'')',
  'P0001',null,'room owner cannot demote their own owner role');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
select is(public.join_chat_room('TST001','Guest B'),'TST001','second guest joins room');
select is((select count(*)::int from public.room_read_states where room_id='TST001'),0,
  'room read receipts are private to each user');
select is((select count(*)::int from public.room_presence where room_id='TST001' and last_seen>now()-interval '90 seconds'),1,
  'room member can see online presence');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
select lives_ok('select public.set_room_member_role(''TST001'',''10000000-0000-4000-8000-000000000002'',''moderator'')','room owner can promote a member to moderator');
select is((select role from public.room_member_roles where room_id='TST001' and user_id='10000000-0000-4000-8000-000000000002'),'moderator','moderator assignment is persisted');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
select is((public.create_room_channel('TST001','moderated-chat','text')).slug,'moderated-chat',
  'moderator can create a text channel');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
insert into public.chat_messages(room_id,sender_name,body) values('TST001','Forged name','hello from A');
select ok((select sender_id='10000000-0000-4000-8000-000000000001'
  and sender_name='Guest A' and channel_id is not null
  from public.chat_messages where room_id='TST001' limit 1),
  'message sender and default channel are assigned by database trigger');
insert into public.chat_message_attachments(message_id,room_id,uploader_id,storage_path,file_name,mime_type,size_bytes)
select id,room_id,sender_id,'TST001/10000000-0000-4000-8000-000000000001/test.txt','test.txt','text/plain',12
from public.chat_messages where room_id='TST001' order by created_at limit 1;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
select is((select count(*)::int from public.chat_messages where room_id='TST001'),1,
  'room member can read room history');
select is((select count(*)::int from public.chat_message_attachments where room_id='TST001'),1,
  'room member can read room attachment metadata');
select is((select count(*)::int from public.notifications where user_id='10000000-0000-4000-8000-000000000002'),1,
  'room message creates a notification for another member');
insert into public.notification_preferences(user_id,room_messages)
values('10000000-0000-4000-8000-000000000002',false)
on conflict(user_id) do update set room_messages=false;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
insert into public.chat_messages(room_id,sender_name,body) values('TST001','Forged name','@Guest B hello');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
select is((select count(*)::int from public.notifications where user_id='10000000-0000-4000-8000-000000000002'),2,
  'mention notifications still arrive when ordinary room notifications are muted');
select is((select count(*)::int from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and kind='mention'),1,
  'mention notification preference is evaluated independently');
update public.notifications set read_at=now()
where user_id='10000000-0000-4000-8000-000000000002' and href='/?room=TST001' and read_at is null;
select is((select count(*)::int from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and read_at is not null),2,
  'room member can mark all their room notifications as read');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}',true);
select is((select count(*)::int from public.notifications where user_id='10000000-0000-4000-8000-000000000002'),0,
  'non-recipient cannot read another users notifications');
update public.notifications set read_at=null where user_id='10000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
select is((select count(*)::int from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and read_at is not null),2,
  'non-recipient cannot modify another users read state');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}',true);
select is((select count(*)::int from public.chat_messages where room_id='TST001'),0,
  'non-member cannot read room history');
select is((select count(*)::int from public.chat_message_attachments where room_id='TST001'),0,
  'non-member cannot read room attachment metadata');
select is((select count(*)::int from public.room_presence where room_id='TST001'),0,
  'non-member cannot see room presence');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
select is(public.create_chat_room('TST002','Guest A'),'TST002','owner can create a second test room');
select throws_ok(
  'insert into public.chat_messages(room_id,sender_name,body,parent_message_id) select ''TST002'',''Forged'',''cross-room reply'',id from public.chat_messages where room_id=''TST001'' limit 1',
  'P0001',null,'cross-room thread replies are rejected'
);


-- A legacy room with no known creator can be claimed by its first valid joiner.
reset role;
insert into public.chat_rooms(room_id,created_by) values('OLD001',null);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
select is(public.join_chat_room('OLD001','Guest A'),'OLD001','legacy room can be rejoined by invite code');
select is((select role from public.room_member_roles where room_id='OLD001' and user_id='10000000-0000-4000-8000-000000000001'),
  'owner','first member claims owner role for a legacy room');

-- Registered identities exercise blocking against an existing friendship and DM.
reset role;
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_anonymous)
values
 ('10000000-0000-4000-8000-000000000004','authenticated','authenticated','block-a@example.test','test',now(),
  '{"provider":"email","providers":["email"]}','{"username":"block_a","display_name":"Block A"}',now(),now(),false),
 ('10000000-0000-4000-8000-000000000005','authenticated','authenticated','block-b@example.test','test',now(),
  '{"provider":"email","providers":["email"]}','{"username":"block_b","display_name":"Block B"}',now(),now(),false);
insert into public.friendships(user_a,user_b)
values('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000005');
insert into public.private_conversations(id,user_a,user_b)
values('10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000005');
insert into public.private_conversation_members(conversation_id,user_id)
values
 ('10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000005');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
select lives_ok('select public.block_user(''10000000-0000-4000-8000-000000000005'')','registered user can block another account');
select ok(not private.can_interact_with('10000000-0000-4000-8000-000000000005'),'block prevents new social interactions');
select ok(not private.is_conversation_member('10000000-0000-4000-8000-000000000006'),'block revokes access to an existing private conversation');
select ok(not exists(select 1 from public.friendships where user_a='10000000-0000-4000-8000-000000000004' and user_b='10000000-0000-4000-8000-000000000005'),'blocking removes the friendship');
select lives_ok('select public.unblock_user(''10000000-0000-4000-8000-000000000005'')','user can unblock an account');
select ok(private.can_interact_with('10000000-0000-4000-8000-000000000005'),'unblocking restores eligibility for future interaction');
select ok(private.is_conversation_member('10000000-0000-4000-8000-000000000006'),'unblocking restores the original DM membership');

-- Verify the per-user message burst guard using the first room member.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
insert into public.chat_messages(room_id,sender_name,body)
select 'TST001','Forged', 'burst ' || n from generate_series(1,6) n;
select throws_ok(
  'insert into public.chat_messages(room_id,sender_name,body) values(''TST001'',''Forged'',''too many'')',
  'P0001',null,'room message burst limit rejects the ninth message in ten seconds'
);

select * from finish();
rollback;
