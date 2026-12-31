alter table public.ai_usage_events
  drop constraint ai_usage_events_provider_check,
  add constraint ai_usage_events_provider_check check (provider in ('openai','fal','xai'));
alter table studio_private.funds
  drop constraint funds_provider_check,
  add constraint funds_provider_check check (provider in ('openai','fal','xai'));
