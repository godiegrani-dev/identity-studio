create function studio_private.image_attempts(month_back integer, source text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  month_start timestamp;
begin
  if not studio_private.can_view() then
    raise insufficient_privilege using message='Acceso restringido';
  end if;
  if month_back is null or month_back not between 0 and 24 then raise exception 'Mes inválido'; end if;
  if source is null or source not in ('openai','fal','xai') then raise exception 'Proveedor inválido'; end if;
  month_start := date_trunc('month',now() at time zone 'America/Mexico_City') - make_interval(months=>month_back);
  return (select coalesce(jsonb_agg(t order by t.at desc),'[]'::jsonb) from (
    select id,created_at as at,provider,operation,quality,model,reference_count as refs,people,category,outcome,
      provider_status as status,elapsed_ms as ms,estimated_usd as cost,cost_ticks as ticks
    from public.ai_usage_events
    where provider=source and operation in ('scene','sheet','preview','preview_edit') and owner_id=auth.uid()
      and created_at >= (month_start at time zone 'America/Mexico_City')
      and created_at < ((month_start+interval '1 month') at time zone 'America/Mexico_City')
    order by created_at desc limit 50
  ) t);
end $$;
create function public.studio_image_attempts(month_back integer, source text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select studio_private.image_attempts(month_back,source)
$$;
revoke all on function studio_private.image_attempts(integer,text),public.studio_image_attempts(integer,text) from public,anon,authenticated;
grant execute on function studio_private.image_attempts(integer,text),public.studio_image_attempts(integer,text) to authenticated;
