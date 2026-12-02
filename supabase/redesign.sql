-- Apply after schema.sql. Additive: does not seed, clear or replace clinic records.
begin;
alter table public.bookings add column if not exists service_id text;
alter table public.bookings add column if not exists duration_minutes integer;

create table if not exists public.clinic_revision (
  singleton boolean primary key check (singleton), revision bigint not null default 0
);
insert into public.clinic_revision(singleton) values(true) on conflict do nothing;
alter table public.clinic_revision enable row level security;
revoke all on public.clinic_revision from public, anon, authenticated;
grant select, update on public.clinic_revision to service_role;

create or replace function public.clinic_touch_revision() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  update public.clinic_revision set revision = revision + 1 where singleton;
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['doctors','reviews','patients','bookings','notifications','admin_users','settings'] loop
    execute format('drop trigger if exists clinic_revision_changed on public.%I', t);
    execute format('create trigger clinic_revision_changed after insert or update or delete or truncate on public.%I for each statement execute function public.clinic_touch_revision()', t);
  end loop;
end $$;

create or replace function public.clinic_snapshot(full_access boolean, slot_date date default null)
returns jsonb language sql stable security invoker set search_path = pg_catalog, public as $$
  select jsonb_build_object(
    'revision', (select revision::text from public.clinic_revision where singleton),
    'doctors', coalesce((select jsonb_agg(d) from public.doctors d),'[]'),
    'reviews', coalesce((select jsonb_agg(r) from public.reviews r),'[]'),
    'settings', coalesce((select jsonb_agg(s) from public.settings s where full_access or s.key in ('online_booking_enabled','clinic_name','redesign.services','redesign.hours')),'[]'),
    'bookings', case when full_access then coalesce((select jsonb_agg(b) from public.bookings b),'[]')
      else coalesce((select jsonb_agg(jsonb_build_object('doctor_id',doctor_id,'appointment_date',appointment_date,
        'appointment_time',appointment_time,'duration_minutes',duration_minutes,'status',status))
        from public.bookings where appointment_date=slot_date),'[]') end,
    'patients', case when full_access then coalesce((select jsonb_agg(p) from public.patients p),'[]') else '[]'::jsonb end,
    'admin_users', case when full_access then coalesce((select jsonb_agg(a) from public.admin_users a),'[]') else '[]'::jsonb end,
    'notifications', case when full_access then coalesce((select jsonb_agg(n) from public.notifications n),'[]') else '[]'::jsonb end
  )
$$;

create or replace function public.clinic_apply(expected_revision text, changes jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  op jsonb; t text; pk text; cols text; vals text; sets text; payload jsonb;
begin
  if (select revision::text from public.clinic_revision where singleton for update) is distinct from expected_revision then
    raise exception using errcode='40001', message='Clinic data changed; refresh and retry';
  end if;
  for op in select value from jsonb_array_elements(changes) loop
    t := op->>'table';
    if t is null or t not in ('doctors','reviews','patients','bookings','notifications','admin_users','settings') then
      raise exception 'Invalid clinic table';
    end if;
    pk := case when t='settings' then 'key' else 'id' end;
    payload := op->'row';
    if op->>'action'='config' and t='settings' and payload->>'key' in ('redesign.services','redesign.hours') then
      insert into public.settings(key,value) values(payload->>'key',payload->>'value')
        on conflict(key) do update set value=excluded.value;
    elsif op->>'action'='delete' then
      execute format('delete from public.%I where %I=$1', t, pk) using op->>'id';
    else
      select string_agg(format('%I',k), ',' order by k), string_agg(format('r.%I',k), ',' order by k),
             string_agg(format('%I=r.%I',k,k), ',' order by k) filter(where k<>pk)
        into cols, vals, sets from jsonb_object_keys(payload) k;
      if op->>'action'='insert' then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) r',t,cols,vals,t) using payload;
      elsif op->>'action'='update' then
        execute format('update public.%I b set %s from jsonb_populate_record(null::public.%I,$1) r where b.%I=r.%I',t,sets,t,pk,pk) using payload;
      else raise exception 'Invalid clinic action'; end if;
    end if;
  end loop;
  return jsonb_build_object('saved',true);
end $$;
revoke all on function public.clinic_snapshot(boolean,date), public.clinic_apply(text,jsonb), public.clinic_touch_revision() from public,anon,authenticated;
grant execute on function public.clinic_snapshot(boolean,date), public.clinic_apply(text,jsonb), public.clinic_touch_revision() to service_role;
commit;
