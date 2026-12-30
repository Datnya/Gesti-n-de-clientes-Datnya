begin;
alter table branding_private.files
  add column if not exists cover_jpeg bytea,
  add column if not exists cover_pages integer;

create or replace function branding_private.clear_outdated_cover()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.content is distinct from old.content then
    new.cover_jpeg := null;
    new.cover_pages := null;
  end if;
  return new;
end $$;
drop trigger if exists clear_outdated_cover on branding_private.files;
create trigger clear_outdated_cover before update of content on branding_private.files
for each row execute function branding_private.clear_outdated_cover();

create or replace function public.branding_list_with_covers()
returns table(file_key text, filename text, mime_type text, size_bytes integer, cover text, cover_pages integer)
language sql stable security definer set search_path='' as $$
  select f.file_key,f.filename,f.mime_type,octet_length(f.content),
    replace(encode(f.cover_jpeg,'base64'),chr(10),''),f.cover_pages
  from branding_private.files f where f.owner_id=auth.uid()
$$;

create or replace function public.branding_save_cover(
  p_file_key text, p_cover text, p_original_hash text, p_pages integer
)
returns boolean language plpgsql security definer set search_path='' as $$
declare image_bytes bytea;
begin
  if auth.uid() is null then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_cover is null or length(p_cover)>349528
    or p_pages is null or p_pages<1 or p_original_hash is null or p_original_hash !~ '^[0-9a-f]{64}$'
  then raise exception 'Vista previa inválida'; end if;
  image_bytes:=decode(p_cover,'base64');
  if octet_length(image_bytes) not between 4 and 262144
    or substring(image_bytes from 1 for 3)<>decode('ffd8ff','hex')
  then raise exception 'Vista previa inválida'; end if;
  update branding_private.files set cover_jpeg=image_bytes,cover_pages=p_pages
  where file_key=p_file_key and owner_id=auth.uid() and mime_type='application/pdf'
    and encode(sha256(content),'hex')=p_original_hash;
  return found;
end $$;
revoke all on function public.branding_list_with_covers(),public.branding_save_cover(text,text,text,integer) from public,anon,authenticated;
grant execute on function public.branding_list_with_covers(),public.branding_save_cover(text,text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
select 'Vistas previas ligeras privadas instaladas' as resultado;
