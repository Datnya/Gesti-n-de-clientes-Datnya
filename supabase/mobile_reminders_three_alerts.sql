begin;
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
    select p.owner_id,'prospect:'||p.id::text,'Reunión con '||p.name,
      p.follow_on,p.meta->'appointment'->>'time'
    from prospect_notes p where p.meta->'appointment'->>'date'=p.follow_on::text
      and p.follow_on in(select date from local_days)
      and coalesce(p.meta->>'deleted','false')<>'true'
      and p.follow_type='Reunión'
  ), scheduled as (
    select m.*, ((m.event_date::text||' '||m.event_time)::timestamp at time zone 'America/Lima') as starts_at
    from meetings m where m.event_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ), reminder_windows as (
    select s.*,
      s.source||':'||s.event_date::text||':'||s.event_time as base_key,
      slot.lead_minutes,slot.label,
      s.starts_at-make_interval(mins=>slot.lead_minutes) as due_at,
      s.starts_at-make_interval(mins=>slot.next_minutes) as expires_at
    from scheduled s
    cross join (values (180,60,'Aviso de 3 horas'),(60,15,'Aviso de 1 hora'),(15,0,'Aviso de 15 minutos'))
      as slot(lead_minutes,next_minutes,label)
  ), due as (
    select d.id as device_id,s.base_key||':'||s.lead_minutes::text as event_key,
      s.due_at,s.expires_at,s.title,
      s.label||' · Reunión el '||to_char(s.event_date,'DD/MM')||' a las '||s.event_time||' (hora de Lima)' as body,
      s.event_date::text as event_day
    from reminder_windows s join mobile_reminders.devices d on d.owner_id=s.owner_id
    where s.due_at<=now() and s.expires_at>now()
      -- The old single-reminder system used the key without a lead-time suffix.
      -- Count an already issued legacy notification in its matching time window.
      and not exists (
        select 1 from mobile_reminders.deliveries legacy
        where legacy.device_id=d.id and legacy.event_key=s.base_key
          and ((legacy.sent_at>=s.due_at and legacy.sent_at<s.expires_at)
               or (legacy.sent_at is null and legacy.lease_until>now()))
      )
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
revoke all on function public.mobile_push_claim() from public,anon,authenticated;
grant execute on function public.mobile_push_claim() to service_role;
select cron.schedule('datnya-mobile-reminders','* * * * *','select mobile_reminders.tick()');
notify pgrst, 'reload schema';
commit;
select 'Tres recordatorios por reunión activados' as resultado;
