-- No automatic enrollment. Only the database owner maintains this list.
create schema if not exists studio_private;
revoke all on schema studio_private from public, anon, authenticated;
grant usage on schema studio_private to authenticated;
create table studio_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table studio_private.funds (
  provider text primary key check (provider in ('openai','fal')),
  amount numeric(12,4) not null check (amount between 0 and 1000000),
  checked_at timestamptz not null default now()
);
alter table studio_private.admins enable row level security;
alter table studio_private.funds enable row level security;
revoke all on studio_private.admins,studio_private.funds from public, anon, authenticated;

alter table public.ai_usage_events add column outcome text
  check(outcome in ('ok','failed','uncertain'));
grant insert(outcome) on public.ai_usage_events to authenticated;

create function studio_private.can_view() returns boolean language sql stable
security definer set search_path='' as $$
  select exists(select 1 from studio_private.admins where user_id=auth.uid())
$$;
create function public.studio_is_admin() returns boolean language sql stable
security invoker set search_path='' as $$ select studio_private.can_view() $$;

create function studio_private.report(month_back int, source text, balance numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  today date := (now() at time zone 'America/Mexico_City')::date;
  start_day date;
  summary jsonb;
  funds jsonb;
begin
  if not studio_private.can_view() then
    raise insufficient_privilege using message='Acceso restringido';
  end if;
  if month_back is null or month_back not between 0 and 24 then raise exception 'Mes inválido'; end if;
  if source is not null or balance is not null then
    insert into studio_private.funds(provider,amount) values(source,balance)
    on conflict(provider) do update set amount=excluded.amount,checked_at=now();
  end if;
  start_day := date_trunc('month',today::timestamp) - make_interval(months=>month_back);
  select coalesce(jsonb_agg(t order by t.day desc,t.provider,t.model),'[]') into summary from (
    select (created_at at time zone 'America/Mexico_City')::date as day,
      provider,model,quality,operation,people,
      count(*) as calls, count(*) filter(where not verified) as unverified,
      count(*) filter(where coalesce(outcome,case when images=1 then 'ok' end)='ok' and images=1) as images,
      count(*) filter(where outcome='failed') as failed,
      count(*) filter(where outcome='uncertain' or (outcome is null and images=0 and operation not in ('analysis','preview_text'))) as uncertain,
      count(*) filter(where estimated_usd is null) as pending,
      coalesce(sum(estimated_usd),0) as cost
    from public.ai_usage_events
    where created_at >= (start_day::timestamp at time zone 'America/Mexico_City')
      and created_at < ((start_day + interval '1 month') at time zone 'America/Mexico_City')
    group by 1,2,3,4,5,6
  ) t;
  select coalesce(jsonb_object_agg(f.provider,jsonb_build_object(
    'at',f.checked_at,'balance',f.amount-s.spent,'pending',s.pending)), '{}')
    into funds from studio_private.funds f cross join lateral (
      select coalesce(sum(e.estimated_usd),0) spent, count(*) filter(where e.estimated_usd is null) pending
      from public.ai_usage_events e where e.provider=f.provider and e.created_at>f.checked_at
    ) s;
  return jsonb_build_object('today',today,'start',start_day,'rows',summary,'funds',funds);
end $$;

create function public.studio_cost_report(month_back int default 0, source text default null, balance numeric default null)
returns jsonb language sql security invoker set search_path='' as $$
  select studio_private.report(month_back,source,balance)
$$;
revoke all on function studio_private.can_view(),public.studio_is_admin(),
  studio_private.report(int,text,numeric),public.studio_cost_report(int,text,numeric)
  from public,anon,authenticated;
grant execute on function studio_private.can_view(),public.studio_is_admin(),
  studio_private.report(int,text,numeric),public.studio_cost_report(int,text,numeric)
  to authenticated;
