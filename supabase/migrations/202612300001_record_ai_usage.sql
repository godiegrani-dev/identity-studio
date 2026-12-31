create table public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  owner_id uuid default auth.uid() references auth.users(id) on delete set null,
  verified boolean not null default false,
  environment varchar(40) not null,
  provider varchar(10) not null check (provider in ('openai','fal')),
  model varchar(100) not null,
  operation varchar(24) not null check (operation in ('scene','sheet','preview','preview_edit','preview_text','analysis')),
  category varchar(50), quality varchar(24),
  people smallint not null check (people between 0 and 2),
  reference_count smallint not null check (reference_count between 0 and 100),
  images smallint not null check (images between 0 and 1),
  group_id uuid default gen_random_uuid(),
  request_id varchar(180) not null,
  input_tokens integer, output_tokens integer, image_input_tokens integer,
  image_output_tokens integer, cached_tokens integer,
  estimated_usd numeric(14,8) check (estimated_usd between 0 and 100),
  price_version date not null,
  unique(owner_id, provider, request_id)
);
create index ai_usage_month_idx on public.ai_usage_events(created_at);
alter table public.ai_usage_events enable row level security;
revoke all on public.ai_usage_events from public, anon, authenticated;
grant select,insert on public.ai_usage_events to service_role;
-- Session writes are telemetry only. Never use unverified records to debit customers.
grant insert (environment, provider, model, operation, category, quality, people,
  reference_count, images, group_id, request_id, input_tokens, output_tokens,
  image_input_tokens, image_output_tokens, cached_tokens, estimated_usd, price_version)
  on public.ai_usage_events to authenticated;
create policy usage_insert_self on public.ai_usage_events for insert to authenticated
  with check (owner_id = (select auth.uid()) and verified = false);

create view public.ai_usage_monthly with (security_invoker = true) as
select date_trunc('month',created_at at time zone 'America/Mexico_City')::date as month,
  environment, verified, provider, model, operation, category, quality, people, price_version,
  count(*) as calls, sum(images) as images,
  count(*) filter (where estimated_usd is null) as pending_cost,
  sum(estimated_usd) as known_usd, round(avg(estimated_usd),8) as avg_usd_per_call,
  case when count(estimated_usd)=count(*) and sum(images)=count(*) and sum(estimated_usd)>0
    then floor(5 * sum(images) / sum(estimated_usd)) end as images_per_5_usd
from public.ai_usage_events
group by 1,2,3,4,5,6,7,8,9,10;
revoke all on public.ai_usage_monthly from public, anon, authenticated;
grant select on public.ai_usage_monthly to service_role;
