begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema if not exists mobile_reminders;
revoke all on schema mobile_reminders from public, anon, authenticated;
create table if not exists mobile_reminders.configuration (
  singleton boolean primary key default true check (singleton),
  worker_token text not null default gen_random_uuid()::text || gen_random_uuid()::text,
  public_key text,
  private_key text
);
insert into mobile_reminders.configuration(singleton) values(true) on conflict do nothing;
create table if not exists mobile_reminders.devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth_secret text not null,
  lead_minutes integer not null default 120 check(lead_minutes in (60,120,180)),
  test_at timestamptz
);
create table if not exists mobile_reminders.deliveries (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references mobile_reminders.devices(id) on delete cascade,
  event_key text not null,
  due_at timestamptz not null,
  expires_at timestamptz not null,
  lease_until timestamptz,
  sent_at timestamptz,
  attempts integer not null default 0,
  unique(device_id,event_key)
);
alter table mobile_reminders.configuration enable row level security;
alter table mobile_reminders.devices enable row level security;
alter table mobile_reminders.deliveries enable row level security;
revoke all on all tables in schema mobile_reminders from public,anon,authenticated;

create or replace function mobile_reminders.valid_endpoint(value text)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(length(value)<=2048 and value ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-zA-Z0-9-]+\.push\.apple\.com|web\.push\.apple\.com|[a-zA-Z0-9-]+\.notify\.windows\.com)/[^[:space:]#]+$',false)
$$;
create or replace function mobile_reminders.decode_notes(value text, prefix text)
returns jsonb language plpgsql immutable set search_path='' as $$
begin
  if left(value,length(prefix))=prefix then return substring(value from length(prefix)+1)::jsonb; end if;
  return '{}'::jsonb;
exception when invalid_text_representation then return '{}'::jsonb;
end $$;
create or replace function public.mobile_push_public_key()
returns text language sql security definer set search_path='' as $$
  select public_key from mobile_reminders.configuration where auth.uid() is not null
$$;
create or replace function public.mobile_push_status(p_endpoint text)
returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('lead_minutes',lead_minutes) from mobile_reminders.devices
  where endpoint=p_endpoint and owner_id=auth.uid()
$$;
create or replace function public.mobile_push_subscribe(p_endpoint text,p_p256dh text,p_auth text,p_lead integer)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Inicia sesión'; end if;
  if not mobile_reminders.valid_endpoint(p_endpoint)
     or coalesce(p_p256dh,'') !~ '^[A-Za-z0-9_-]{87}$'
     or coalesce(p_auth,'') !~ '^[A-Za-z0-9_-]{22}$'
     or p_lead not in (60,120,180) then raise exception 'Suscripción inválida'; end if;
  -- An endpoint may only be updated if the device proves possession of the subscription secret.
  insert into mobile_reminders.devices(owner_id, endpoint, p256dh, auth_secret, lead_minutes)
    values(actor,p_endpoint,p_p256dh,p_auth,p_lead)
  on conflict(endpoint) do update set owner_id=actor,p256dh=p_p256dh,auth_secret=p_auth,lead_minutes=p_lead,
    test_at=case when mobile_reminders.devices.owner_id=actor then mobile_reminders.devices.test_at else null end
  where mobile_reminders.devices.owner_id=actor and mobile_reminders.devices.auth_secret=p_auth;
  if not found then raise exception 'No se pudo verificar la suscripción del dispositivo'; end if;
end $$;
create or replace function public.mobile_push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path='' as $$
  delete from mobile_reminders.devices where endpoint=p_endpoint and owner_id=auth.uid()
$$;
create or replace function public.mobile_push_test(p_endpoint text)
returns void language plpgsql security definer set search_path='' as $$
begin
  update mobile_reminders.devices set test_at=now() where endpoint=p_endpoint and owner_id=auth.uid();
  if not found then raise exception 'Activa los recordatorios primero'; end if;
end $$;
create or replace function public.mobile_push_worker_config(p_token text,p_public text,p_private text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare output jsonb;
begin
  if not exists(select 1 from mobile_reminders.configuration where worker_token=p_token) then return null; end if;
  update mobile_reminders.configuration
    set public_key=p_public,private_key=p_private
    where public_key is null and p_public is not null and p_private is not null;
  select jsonb_build_object('public_key',public_key,'private_key',private_key) into output from mobile_reminders.configuration;
  return output;
end $$;
create or replace function public.mobile_push_claim()
returns table(delivery_id uuid, endpoint text, p256dh text, auth_secret text, title text, body text, event_day text, tag text, ttl integer)
language sql security definer set search_path='' as $$
  with local_days as (
    select (now() at time zone 'America/Lima')::date + n as date from generate_series(0,1) n
  ), event_notes as (
    select e.*,mobile_reminders.decode_notes(e.notes,'DM:1:') as meta
    from public.calendar_events e where e.kind='meeting' and not e.completed
  ), prospect_notes as (
    select p.*,mobile_reminders.decode_notes(p.notes,'DM:prospect:1:') as meta
    from public.prospects p where p.follow_on is not null and p.stage not in ('Servicio cerrado','Descartado')
  ), meetings as (
    select e.owner_id,'calendar:'||e.id::text as source,e.title,d.date as event_date,e.meta->>'eventTime' as event_time
    from event_notes e cross join local_days d
    where d.date>=e.event_date and
      case coalesce(e.meta->'goal'->>'frequency','once')
        when 'daily' then true
        when 'weekly' then extract(dow from d.date)::text=e.meta->'goal'->>'weekday'
        when 'monthly' then extract(day from d.date)=least(extract(day from e.event_date), extract(day from (date_trunc('month',d.date)+interval '1 month - 1 day')))
        else d.date=e.event_date end
      and not coalesce(e.meta->'goal'->'completions' ? d.date::text,false)
    union all
    select p.owner_id,'prospect:'||p.id::text,coalesce(p.meta->'appointment'->>'title','Reunión con '||p.name),
      p.follow_on,p.meta->'appointment'->>'time'
    from prospect_notes p where p.meta->'appointment'->>'date'=p.follow_on::text
      and p.follow_on in(select date from local_days)
      and coalesce(p.meta->>'deleted','false')<>'true'
      and p.follow_type='Reunión'
  ), scheduled as (
    select m.*, ((m.event_date::text||' '||m.event_time)::timestamp at time zone 'America/Lima') as starts_at
    from meetings m where m.event_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ), due as (
    select d.id as device_id,
      s.source||':'||s.event_date::text||':'||s.event_time as event_key,
      s.starts_at-make_interval(mins=>d.lead_minutes) as due_at,s.starts_at as expires_at,
      s.title, to_char(s.event_date,'DD/MM')||' a las '||s.event_time||' (hora de Lima)' as body,s.event_date::text as event_day
    from scheduled s join mobile_reminders.devices d on d.owner_id=s.owner_id
    where s.starts_at>now() and s.starts_at-make_interval(mins=>d.lead_minutes)<=now()
    union all
    select d.id,'test:'||extract(epoch from d.test_at)::text,d.test_at,d.test_at+interval '10 minutes',
      'Gestión de Clientes','Los avisos de reuniones funcionan en este dispositivo.',(now() at time zone 'America/Lima')::date::text
    from mobile_reminders.devices d where d.test_at between now()-interval '10 minutes' and now()
  ), claimed as (
    insert into mobile_reminders.deliveries(device_id,event_key,due_at,expires_at,lease_until,attempts)
      select device_id,event_key,due_at,expires_at,now()+interval '90 seconds',1 from due
      on conflict(device_id,event_key) do update set lease_until=now()+interval '90 seconds',attempts=mobile_reminders.deliveries.attempts+1
        where mobile_reminders.deliveries.sent_at is null and mobile_reminders.deliveries.lease_until<now()
          and mobile_reminders.deliveries.attempts<5
      returning id,device_id,event_key,expires_at
  )
  select c.id,d.endpoint,d.p256dh,d.auth_secret,left(q.title,160),q.body,q.event_day,q.event_key,
    greatest(1,least(10800,extract(epoch from c.expires_at-now())::integer))
  from claimed c join mobile_reminders.devices d on d.id=c.device_id
  join due q on q.device_id=c.device_id and q.event_key=c.event_key
$$;
create or replace function public.mobile_push_finish(p_delivery uuid,p_outcome text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_outcome='gone' then
    delete from mobile_reminders.devices where id=(select device_id from mobile_reminders.deliveries where id=p_delivery);
  elsif p_outcome='sent' then
    update mobile_reminders.deliveries set sent_at=now() where id=p_delivery;
  elsif p_outcome='retry' then
    update mobile_reminders.deliveries set lease_until=now()+interval '90 seconds' where id=p_delivery and sent_at is null;
  end if;
end $$;
revoke all on function public.mobile_push_public_key(),public.mobile_push_status(text),public.mobile_push_subscribe(text,text,text,integer),public.mobile_push_unsubscribe(text),public.mobile_push_test(text) from public,anon,authenticated;
grant execute on function public.mobile_push_public_key(),public.mobile_push_status(text),public.mobile_push_subscribe(text,text,text,integer),public.mobile_push_unsubscribe(text),public.mobile_push_test(text) to authenticated;
revoke all on function public.mobile_push_worker_config(text,text,text),public.mobile_push_claim(),public.mobile_push_finish(uuid,text) from public,anon,authenticated;
grant execute on function public.mobile_push_worker_config(text,text,text),public.mobile_push_claim(),public.mobile_push_finish(uuid,text) to service_role;

create or replace function mobile_reminders.tick()
returns void language plpgsql security definer set search_path='' as $$
begin
  delete from mobile_reminders.deliveries where expires_at<now()-interval '14 days';
  perform net.http_post(
    url := 'https://pmwslhdbfoobnlufxhfj.supabase.co/functions/v1/reminder-push',
    headers := jsonb_build_object('Content-Type','application/json','x-reminder-worker',(select worker_token from mobile_reminders.configuration)),
    body := '{}'::jsonb, timeout_milliseconds := 25000
  );
end $$;
revoke all on function mobile_reminders.tick() from public,anon,authenticated;
select cron.schedule('datnya-mobile-reminders','*/2 * * * *','select mobile_reminders.tick()');
notify pgrst, 'reload schema';
commit;
select 'Recordatorios móviles instalados' as resultado;
