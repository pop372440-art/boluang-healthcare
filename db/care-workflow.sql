begin;
create schema if not exists care_private;
create table public.care_cases (
 id uuid primary key default gen_random_uuid(), patient_ref text not null check(length(patient_ref) between 1 and 160),
 village_moo integer not null check(village_moo between 1 and 13), assigned_to uuid not null references auth.users(id),
 status text not null default 'assigned' check(status in ('assigned','visited','referred','follow_up','closed')),
 due_at timestamptz not null, created_at timestamptz not null default now(), closed_at timestamptz,
 version integer not null default 1, note text not null, referral_unit text, closure_reason text,
 travel_savings numeric check(travel_savings>=0), savings_method text,
 check((status='closed')=(closed_at is not null)),
 check(travel_savings is null or nullif(trim(savings_method),'') is not null)
);
create table public.care_events(id uuid primary key default gen_random_uuid(),case_id uuid not null references public.care_cases(id),actor uuid not null references auth.users(id),occurred_at timestamptz not null default now(),from_status text,to_status text not null,note text not null);
alter table public.care_cases enable row level security;
alter table public.care_events enable row level security;
revoke all on public.care_cases,public.care_events from anon,authenticated;
create function care_private.allowed(moo integer,writing boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
 and (u.raw_app_meta_data->>'healthcare_role'='admin' or
 (u.raw_app_meta_data->>'healthcare_role'=any(case when writing then array['clinician'] else array['clinician','viewer'] end)
 and coalesce(u.raw_app_meta_data->'healthcare_villages','[]'::jsonb) @> to_jsonb(array[moo]))));
$$;
create function care_private.manage(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.care_cases; prior text; uid uuid:=auth.uid(); result jsonb; dest text; assignee uuid;
begin
 if uid is null then raise exception 'authentication required' using errcode='42501';end if;
 if payload->>'action'='list' then
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from (select * from public.care_cases where care_private.allowed(village_moo) order by created_at desc limit 1001) t;
 return result;
 end if;
 if payload->>'action'='create' then
 if not care_private.allowed((payload->>'village_moo')::integer,true) then raise exception 'forbidden' using errcode='42501';end if;
 assignee:=(payload->>'assigned_to')::uuid;
 if not exists(select 1 from auth.users u where u.id=assignee and u.email_confirmed_at is not null and
 (u.raw_app_meta_data->>'healthcare_role'='admin' or (u.raw_app_meta_data->>'healthcare_role'='clinician' and coalesce(u.raw_app_meta_data->'healthcare_villages','[]'::jsonb) @> to_jsonb(array[(payload->>'village_moo')::integer])))) then raise exception 'assignee outside scope';end if;
 insert into public.care_cases(patient_ref,village_moo,assigned_to,due_at,note) values(payload->>'patient_ref',(payload->>'village_moo')::integer,assignee,(payload->>'due_at')::timestamptz,payload->>'note') returning * into c;
 else
 select * into c from public.care_cases where id=(payload->>'id')::uuid for update;
 if not found or not care_private.allowed(c.village_moo,true) then raise exception 'forbidden' using errcode='42501';end if;
 if c.version<>(payload->>'version')::integer or payload->>'version' is null then raise exception 'version conflict' using errcode='40001';end if;
 prior:=c.status;dest:=payload->>'status';
 if not ((prior='assigned' and dest='visited') or (prior='visited' and dest in ('referred','follow_up')) or (prior='referred' and dest='follow_up') or (prior='follow_up' and dest in ('visited','closed'))) then raise exception 'invalid transition';end if;
 if dest='referred' and nullif(trim(payload->>'referral_unit'),'') is null then raise exception 'referral unit required';end if;
 if dest='closed' and nullif(trim(payload->>'closure_reason'),'') is null then raise exception 'closure reason required';end if;
 update public.care_cases set status=dest,note=payload->>'note',referral_unit=coalesce(payload->>'referral_unit',referral_unit),closure_reason=payload->>'closure_reason',closed_at=case when dest='closed' then now() end,version=version+1,travel_savings=(payload->>'travel_savings')::numeric,savings_method=payload->>'savings_method' where id=c.id returning * into c;
 end if;
 if nullif(trim(c.note),'') is null or length(c.note)>4000 then raise exception 'note required (max 4000)';end if;
 insert into public.care_events(case_id,actor,from_status,to_status,note) values(c.id,uid,prior,c.status,c.note);
 return to_jsonb(c);
end;$$;
revoke all on schema care_private from public;
grant usage on schema care_private to authenticated;
revoke all on function care_private.allowed(integer,boolean),care_private.manage(jsonb) from public,anon;
grant execute on function care_private.manage(jsonb) to authenticated;
create function public.manage_care(payload jsonb) returns jsonb language sql security invoker set search_path='' as $$select care_private.manage(payload);$$;
revoke all on function public.manage_care(jsonb) from public,anon;
grant execute on function public.manage_care(jsonb) to authenticated;
create index care_cases_village_created on public.care_cases(village_moo,created_at desc);
create index care_events_case on public.care_events(case_id);
commit;
