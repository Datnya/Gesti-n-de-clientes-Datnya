begin;
-- A separate, revocable capability for CRM and agenda only. No service-role key.
create schema if not exists codex_bridge_private;
revoke all on schema codex_bridge_private from public, anon, authenticated;
create table if not exists codex_bridge_private.connections (
  digest text primary key check (length(digest)=64),
  owner_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table codex_bridge_private.connections enable row level security;
revoke all on table codex_bridge_private.connections from public, anon, authenticated;

-- Decode only the metadata format already used by the app. Legacy notes survive.
create or replace function codex_bridge_private.prospect_meta(p_notes text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare m jsonb;
begin
  if left(p_notes,14)='DM:prospect:1:' then
    begin
      m := substring(p_notes from 15)::jsonb;
      if jsonb_typeof(m)='object' and m ? 'notes' then return m; end if;
    exception when others then null;
    end;
  end if;
  return jsonb_build_object('notes',p_notes);
end $$;
revoke all on function codex_bridge_private.prospect_meta(text) from public, anon, authenticated;

create or replace function codex_bridge_private.meeting_time(p_notes text)
returns text language plpgsql immutable set search_path='' as $$
begin
  if left(p_notes,5)='DM:1:' then return (substring(p_notes from 6)::jsonb)->>'eventTime'; end if;
  return null;
exception when invalid_text_representation then return null;
end $$;
revoke all on function codex_bridge_private.meeting_time(text) from public, anon, authenticated;

create or replace function codex_bridge_private.prospect_view(p public.prospects)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'id',p.id,'name',p.name,'company',p.company,'sector',p.segment,
    'role',p.role,'contact',p.contact,'channel',p.source,'market',p.market,
    'service',p.service,'stage',p.stage,'last_contact_on',p.last_contact_on,
    'follow_on',p.follow_on,'follow_type',p.follow_type,
    'appointment',case when codex_bridge_private.prospect_meta(p.notes)->'appointment'->>'date'=p.follow_on::text
      then codex_bridge_private.prospect_meta(p.notes)->'appointment' else null end
  )
$$;
revoke all on function codex_bridge_private.prospect_view(public.prospects) from public, anon, authenticated;

create or replace function public.codex_crm(p_token text,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  p public.prospects%rowtype;
  e public.calendar_events%rowtype;
  pid uuid;
  rid uuid;
  name_text text;
  stage_text text;
  search_text text;
  meeting_date date;
  from_date date;
  to_date date;
  meeting_time text;
  contact_data jsonb;
  meta jsonb;
  result jsonb;
  today_lima date := (now() at time zone 'America/Lima')::date;
begin
  -- The only way in is a randomly generated, non-admin key; it is never returned.
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Conexión no autorizada' using errcode='42501'; end if;
  select c.owner_id into actor from codex_bridge_private.connections c
    where c.digest=encode(sha256(convert_to(p_token,'UTF8')),'hex') and c.revoked_at is null;
  if actor is null then raise exception 'Conexión no autorizada' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>24000 then
    raise exception 'Solicitud inválida';
  end if;
  if p_action='ping' then
    return jsonb_build_object('ok',true,'scope','CRM y reuniones','timezone','America/Lima','today',today_lima);
  elsif p_action='find_prospects' then
    search_text := left(coalesce(p_payload->>'query',''),150);
    select coalesce(jsonb_agg(codex_bridge_private.prospect_view(q)),'[]'::jsonb) into result
      from (select s.* from public.prospects s where s.owner_id=actor
        and coalesce((codex_bridge_private.prospect_meta(s.notes)->>'deleted')::boolean,false)=false
        and (s.name ilike '%'||search_text||'%' or coalesce(s.company,'') ilike '%'||search_text||'%')
        order by s.name limit 100) q;
    return result;
  elsif p_action='list_appointments' then
    from_date := coalesce(nullif(p_payload->>'from','')::date,today_lima);
    to_date := coalesce(nullif(p_payload->>'to','')::date,from_date+30);
    if to_date<from_date or to_date-from_date>92 then raise exception 'El intervalo debe ser de hasta 92 días'; end if;
    select coalesce(jsonb_agg(q.entry order by q.day,q.sort_title),'[]'::jsonb) into result from (
      select s.follow_on as day,s.name as sort_title,
        jsonb_build_object('kind','prospecto','prospect',codex_bridge_private.prospect_view(s)) as entry
      from public.prospects s where s.owner_id=actor and s.follow_on between from_date and to_date
        and s.stage not in ('Servicio cerrado','Descartado')
        and not coalesce((codex_bridge_private.prospect_meta(s.notes)->>'deleted')::boolean,false)
      union all
      select a.event_date,a.title,jsonb_build_object('kind','reunión','id',a.id,'title',a.title,'date',a.event_date,'completed',a.completed,
        'time',codex_bridge_private.meeting_time(a.notes))
      from public.calendar_events a where a.owner_id=actor and a.event_date between from_date and to_date and a.kind='meeting'
    ) q;
    return result;
  elsif coalesce(p_action,'') not in ('save_prospect','schedule') then
    raise exception 'Operación no permitida' using errcode='42501';
  end if;

  if p_action='schedule' then
    if coalesce(p_payload->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_payload->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Indica fecha AAAA-MM-DD y hora HH:MM en Lima';
    end if;
    meeting_date := (p_payload->>'date')::date;
    meeting_time := p_payload->>'time';
    if meeting_date<today_lima then raise exception 'La fecha de una nueva reunión debe ser hoy o futura'; end if;
  end if;

  -- A meeting without a prospect is an ordinary calendar record.
  if p_action='schedule' and not (p_payload ? 'prospect_id') and nullif(trim(p_payload->>'name'),'') is null then
    name_text := nullif(trim(p_payload->>'title'),'');
    if name_text is null or length(name_text)>240 then raise exception 'Indica un título válido'; end if;
    rid := coalesce(nullif(p_payload->>'request_id','')::uuid,gen_random_uuid());
    insert into public.calendar_events(id,owner_id,kind,title,event_date,remind_days,notes,completed)
      values(rid,actor,'meeting',name_text,meeting_date,1,
        'DM:1:'||jsonb_build_object('notes',nullif(p_payload->>'description',''),'eventTime',meeting_time)::text,false)
      on conflict(id) do nothing;
    select * into e from public.calendar_events a where a.id=rid and a.owner_id=actor;
    if e.id is null or e.kind<>'meeting' then raise exception 'No se pudo registrar la reunión'; end if;
    return jsonb_build_object('id',e.id,'title',e.title,'date',e.event_date,'time',codex_bridge_private.meeting_time(e.notes),'timezone','America/Lima');
  end if;

  -- Only these explicit fields can be changed; owner_id is always from the key.
  pid := coalesce(nullif(p_payload->>'prospect_id','')::uuid,nullif(p_payload->>'request_id','')::uuid,gen_random_uuid());
  select * into p from public.prospects s where s.id=pid and s.owner_id=actor for update;
  if p_payload ? 'prospect_id' and p.id is null then raise exception 'Prospecto no encontrado'; end if;
  if p.id is not null and coalesce((codex_bridge_private.prospect_meta(p.notes)->>'deleted')::boolean,false) then
    raise exception 'Prospecto no encontrado';
  end if;
  name_text := case when p_payload ? 'name' then nullif(trim(p_payload->>'name'),'') else p.name end;
  if name_text is null or length(name_text)>240 then raise exception 'Indica el nombre del contacto'; end if;
  stage_text := coalesce(nullif(p_payload->>'stage',''),p.stage,case when p_action='schedule' then 'Reunión y propuesta' else 'Por contactar' end);
  if stage_text not in ('Por contactar','Primera interacción','Reunión y propuesta','Seguimiento','Servicio cerrado','Descartado') then
    raise exception 'Fase inválida';
  end if;
  if p_action='schedule' and stage_text in ('Servicio cerrado','Descartado') then
    raise exception 'Para agendar una reunión, el prospecto debe estar en una fase activa';
  end if;
  contact_data := null;
  if p_payload ? 'phone' or p_payload ? 'email' then
    if left(p.contact,13)='DM:contact:1:' then contact_data := substring(p.contact from 14)::jsonb;
    else contact_data := jsonb_build_object('phone','','email','','extra',p.contact); end if;
    if p_payload ? 'phone' then contact_data := contact_data||jsonb_build_object('phone',coalesce(p_payload->>'phone','')); end if;
    if p_payload ? 'email' then contact_data := contact_data||jsonb_build_object('email',coalesce(p_payload->>'email','')); end if;
  end if;
  meta := codex_bridge_private.prospect_meta(p.notes);
  if p_action='schedule' then
    meta := meta||jsonb_build_object('appointment',jsonb_build_object('date',meeting_date::text,'time',meeting_time,'title',left(coalesce(nullif(trim(p_payload->>'title'),''),'Reunión con '||name_text),240)));
  end if;

  if p.id is null then
    insert into public.prospects(id,owner_id,name,company,segment,role,contact,source,market,service,stage,last_contact_on,follow_on,follow_type,notes)
    values(pid,actor,name_text,nullif(trim(p_payload->>'company'),''),nullif(trim(p_payload->>'sector'),''),
      nullif(trim(p_payload->>'role'),''),case when contact_data is not null then 'DM:contact:1:'||contact_data::text end,
      nullif(trim(p_payload->>'channel'),''),nullif(trim(p_payload->>'market'),''),
      coalesce(nullif(trim(p_payload->>'service'),''),'Por definir'),stage_text,
      coalesce(nullif(p_payload->>'last_contact_on','')::date,case when p_action='schedule' then today_lima end),
      case when p_action='schedule' then meeting_date else nullif(p_payload->>'follow_on','')::date end,
      case when p_action='schedule' then 'Reunión' else nullif(trim(p_payload->>'follow_type'),'') end,
      case when p_action='schedule' then 'DM:prospect:1:'||meta::text end)
    returning * into p;
  else
    update public.prospects s set
      name=name_text, stage=stage_text,
      company=case when p_payload ? 'company' then nullif(trim(p_payload->>'company'),'') else s.company end,
      segment=case when p_payload ? 'sector' then nullif(trim(p_payload->>'sector'),'') else s.segment end,
      role=case when p_payload ? 'role' then nullif(trim(p_payload->>'role'),'') else s.role end,
      contact=case when contact_data is not null then 'DM:contact:1:'||contact_data::text else s.contact end,
      source=case when p_payload ? 'channel' then nullif(trim(p_payload->>'channel'),'') else s.source end,
      market=case when p_payload ? 'market' then nullif(trim(p_payload->>'market'),'') else s.market end,
      service=case when p_payload ? 'service' then coalesce(nullif(trim(p_payload->>'service'),''),'Por definir') else s.service end,
      last_contact_on=case when p_payload ? 'last_contact_on' then nullif(p_payload->>'last_contact_on','')::date when p_action='schedule' then today_lima else s.last_contact_on end,
      follow_on=case when p_action='schedule' then meeting_date when p_payload ? 'follow_on' then nullif(p_payload->>'follow_on','')::date else s.follow_on end,
      follow_type=case when p_action='schedule' then 'Reunión' when p_payload ? 'follow_type' then nullif(trim(p_payload->>'follow_type'),'') else s.follow_type end,
      notes=case when p_action='schedule' then 'DM:prospect:1:'||meta::text
        when p_payload ? 'follow_on' and s.follow_on is distinct from nullif(p_payload->>'follow_on','')::date then 'DM:prospect:1:'||(meta-'appointment')::text else s.notes end
      where s.id=pid and s.owner_id=actor returning * into p;
  end if;
  return codex_bridge_private.prospect_view(p);
end $$;
revoke all on function public.codex_crm(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.codex_crm(text,text,jsonb) to anon, authenticated;
commit;
