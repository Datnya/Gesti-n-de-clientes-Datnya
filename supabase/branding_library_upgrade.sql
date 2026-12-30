begin;

-- Keep every existing document and the original Codex upload endpoint.
alter table branding_private.files
  drop constraint if exists files_file_key_check,
  drop constraint if exists files_mime_type_check;
alter table branding_private.files
  add constraint files_file_key_check check (
    file_key in ('manual','brochure','cv','firma','logo') or
    file_key ~ '^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ),
  add constraint files_mime_type_check check (
    mime_type in ('application/pdf','image/png','image/jpeg','image/webp')
  );

-- PostgREST can stream the original bytes instead of encoding them as JSON.
do $$
begin
  if to_regtype('public."application/octet-stream"') is null then
    create domain public."application/octet-stream" as bytea;
  end if;
end $$;

create or replace function public.branding_get_bytes(p_file_key text)
returns public."application/octet-stream"
language sql stable security definer set search_path='' as $$
  select f.content::public."application/octet-stream"
  from branding_private.files f
  where f.owner_id=auth.uid() and f.file_key=p_file_key
$$;

create or replace function public.branding_upload_file(
  p_filename text, p_mime_type text, p_data text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  new_key text := 'custom-' || gen_random_uuid()::text;
  file_bytes bytea;
begin
  if actor is null then
    raise exception 'Inicia sesión para subir archivos' using errcode='42501';
  end if;
  if p_filename is null or length(trim(p_filename)) not between 1 and 180
    or p_filename ~ '[[:cntrl:]]' or position('/' in p_filename)>0 or position(chr(92) in p_filename)>0
    or coalesce(p_mime_type,'') not in ('application/pdf','image/png','image/jpeg','image/webp')
    or p_data is null or length(p_data)>11184816 then
    raise exception 'Archivo inválido';
  end if;
  file_bytes := decode(p_data,'base64');
  if octet_length(file_bytes) not between 1 and 8388608 then
    raise exception 'El archivo debe pesar como máximo 8 MB';
  end if;
  if (p_mime_type='application/pdf' and substring(file_bytes from 1 for 5)<>decode('255044462d','hex'))
    or (p_mime_type='image/png' and substring(file_bytes from 1 for 8)<>decode('89504e470d0a1a0a','hex'))
    or (p_mime_type='image/jpeg' and substring(file_bytes from 1 for 3)<>decode('ffd8ff','hex'))
    or (p_mime_type='image/webp' and (substring(file_bytes from 1 for 4)<>decode('52494646','hex') or substring(file_bytes from 9 for 4)<>decode('57454250','hex'))) then
    raise exception 'El archivo no coincide con su formato';
  end if;
  insert into branding_private.files(owner_id,file_key,filename,mime_type,content)
  values(actor,new_key,trim(p_filename),p_mime_type,file_bytes);
  return jsonb_build_object('file_key',new_key,'filename',trim(p_filename),'mime_type',p_mime_type,'size_bytes',octet_length(file_bytes));
end $$;

revoke all on function public.branding_get_bytes(text),public.branding_upload_file(text,text,text) from public,anon,authenticated;
grant execute on function public.branding_get_bytes(text),public.branding_upload_file(text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
select 'Carga manual y descarga binaria de branding instaladas' as resultado;
