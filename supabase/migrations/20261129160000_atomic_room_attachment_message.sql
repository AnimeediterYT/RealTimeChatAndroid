-- Atomically create a room message and its attachment metadata.
-- Storage upload remains client-side; failed RPC calls are compensated by deleting the uploaded object.
create or replace function public.send_room_attachment(
  p_room_id text,
  p_channel_id uuid,
  p_storage_path text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_message public.chat_messages%rowtype;
  v_expected_prefix text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_room_id is null or length(btrim(p_room_id)) = 0 then
    raise exception 'Room is required' using errcode = '22023';
  end if;

  if p_file_name is null
     or length(p_file_name) = 0
     or length(p_file_name) > 180
     or position('/' in p_file_name) > 0
     or position(chr(92) in p_file_name) > 0
     or p_file_name ~ '[[:cntrl:]]' then
    raise exception 'Invalid attachment filename' using errcode = '22023';
  end if;

  if p_mime_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain') then
    raise exception 'Unsupported attachment type' using errcode = '22023';
  end if;

  if p_size_bytes is null or p_size_bytes < 1 or p_size_bytes > 10485760 then
    raise exception 'Attachment must be between 1 byte and 10 MB' using errcode = '22023';
  end if;

  v_expected_prefix := p_room_id || '/' || v_user_id::text || '/';
  if p_storage_path is null
     or left(p_storage_path, length(v_expected_prefix)) <> v_expected_prefix
     or p_storage_path ~ '(^|/)\.\.(/|$)'
     or position('//' in p_storage_path) > 0 then
    raise exception 'Attachment path does not belong to this room member' using errcode = '42501';
  end if;

  insert into public.chat_messages (room_id, body, channel_id)
  values (p_room_id, '📎 ' || p_file_name, p_channel_id)
  returning * into v_message;

  insert into public.chat_message_attachments (
    message_id, room_id, uploader_id, storage_path, file_name, mime_type, size_bytes
  ) values (
    v_message.id, p_room_id, v_user_id, p_storage_path, p_file_name, p_mime_type, p_size_bytes
  );

  return to_jsonb(v_message);
end;
$function$;

revoke all on function public.send_room_attachment(text, uuid, text, text, text, bigint) from public;
revoke all on function public.send_room_attachment(text, uuid, text, text, text, bigint) from anon;
grant execute on function public.send_room_attachment(text, uuid, text, text, text, bigint) to authenticated;
