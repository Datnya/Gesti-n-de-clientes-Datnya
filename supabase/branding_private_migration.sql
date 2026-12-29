begin;

create schema if not exists branding_private;
revoke all on schema branding_private from public, anon, authenticated;

create table if not exists branding_private.files (
  owner_id uuid not null references auth.users(id) on delete cascade,
  file_key text not null check (file_key in ('manual','brochure','cv','firma','logo')),
  filename text not null check (length(filename) between 1 and 180),
  mime_type text not null check (mime_type in ('application/pdf','image/png')),
  content bytea not null check (octet_length(content) between 1 and 8388608),
  updated_at timestamptz not null default now(),
  primary key(owner_id,file_key)
);
alter table branding_private.files enable row level security;
revoke all on branding_private.files from public,anon,authenticated;

-- The authenticated application can read only the signed-in owner's catalog.
create or replace function public.branding_list_files()
returns table(file_key text, filename text, mime_type text, size_bytes integer)
language sql stable security definer set search_path='' as $$
  select f.file_key,f.filename,f.mime_type,octet_length(f.content)
  from branding_private.files f where f.owner_id=auth.uid()
$$;

create or replace function public.branding_get_file(p_file_key text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('filename',f.filename,'mime_type',f.mime_type,'data',encode(f.content,'base64'))
  from branding_private.files f where f.owner_id=auth.uid() and f.file_key=p_file_key
$$;

-- Local Codex may install the five branding assets using its revocable key.
-- No access to any other account or database objects is granted.
create or replace function public.codex_put_branding_file(
  p_token text, p_file_key text, p_filename text, p_mime_type text, p_data text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; file_bytes bytea; expected_mime text;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Conexión no autorizada' using errcode='42501';
  end if;
  select c.owner_id into actor from codex_bridge_private.connections c
    where c.digest=encode(sha256(convert_to(p_token,'UTF8')),'hex') and c.revoked_at is null;
  if actor is null then raise exception 'Conexión no autorizada' using errcode='42501'; end if;
  if coalesce(p_file_key,'') not in ('manual','brochure','cv','firma','logo')
    or p_filename is null or length(p_filename) not between 1 and 180
    or p_filename ~ '[[:cntrl:]]' or position('/' in p_filename)>0 or position(chr(92) in p_filename)>0
    or p_data is null or length(p_data)>11184816 then raise exception 'Archivo inválido'; end if;
  expected_mime := case when p_file_key in ('manual','brochure','cv') then 'application/pdf' else 'image/png' end;
  if p_mime_type is distinct from expected_mime then raise exception 'Formato de archivo incorrecto'; end if;
  file_bytes := decode(p_data,'base64');
  if octet_length(file_bytes) not between 1 and 8388608 then raise exception 'Tamaño de archivo inválido'; end if;
  if (expected_mime='application/pdf' and substring(file_bytes from 1 for 5)<>decode('255044462d','hex'))
    or (expected_mime='image/png' and substring(file_bytes from 1 for 8)<>decode('89504e470d0a1a0a','hex')) then
    raise exception 'El archivo no coincide con su formato'; end if;
  insert into branding_private.files(owner_id,file_key,filename,mime_type,content) values(actor,p_file_key,p_filename,p_mime_type,file_bytes)
  on conflict(owner_id,file_key) do update set filename=excluded.filename,mime_type=excluded.mime_type,content=excluded.content,updated_at=now();
  return jsonb_build_object('file_key',p_file_key,'filename',p_filename,'size_bytes',octet_length(file_bytes),'sha256',encode(sha256(file_bytes),'hex'));
end $$;

revoke all on function public.branding_list_files(),public.branding_get_file(text) from public,anon,authenticated;
grant execute on function public.branding_list_files(),public.branding_get_file(text) to authenticated;
revoke all on function public.codex_put_branding_file(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.codex_put_branding_file(text,text,text,text,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select 'Biblioteca privada de branding instalada' as resultado;
