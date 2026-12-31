alter table public.ai_usage_events
  add column provider_status smallint check(provider_status between 100 and 599),
  add column elapsed_ms integer check(elapsed_ms >= 0),
  add column cost_ticks bigint check(cost_ticks between 0 and 1000000000000);
grant insert(provider_status,elapsed_ms,cost_ticks) on public.ai_usage_events to authenticated;

create function studio_private.grok_attempts(month_back integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  month_start timestamp;
begin
  if not studio_private.can_view() then
    raise insufficient_privilege using message='Acceso restringido';
  end if;
  if month_back is null or month_back not between 0 and 24 then raise exception 'Mes inválido'; end if;
  month_start := date_trunc('month',now() at time zone 'America/Mexico_City') - make_interval(months=>month_back);
  return (select coalesce(jsonb_agg(t order by t.at desc),'[]'::jsonb) from (
    select id,created_at as at,model,reference_count as refs,people,category,outcome,
      provider_status as status,elapsed_ms as ms,estimated_usd as cost,cost_ticks as ticks
    from public.ai_usage_events
    where provider='xai' and operation='scene' and owner_id=auth.uid()
      and created_at >= (month_start at time zone 'America/Mexico_City')
      and created_at < ((month_start+interval '1 month') at time zone 'America/Mexico_City')
    order by created_at desc limit 50
  ) t);
end $$;
create function public.studio_grok_attempts(month_back integer) returns jsonb
language sql stable security invoker set search_path='' as $$
  select studio_private.grok_attempts(month_back)
$$;
revoke all on function studio_private.grok_attempts(integer),public.studio_grok_attempts(integer) from public,anon,authenticated;
grant execute on function studio_private.grok_attempts(integer),public.studio_grok_attempts(integer) to authenticated;
