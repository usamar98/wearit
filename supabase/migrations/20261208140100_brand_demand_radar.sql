-- Reuse the existing business credit ledger and per-provider spending controls.
alter table public.brand_jobs drop constraint brand_jobs_provider_check;
alter table public.brand_jobs add constraint brand_jobs_provider_check
  check (provider in ('fal','scrapecreators','gemini','dataforseo'));

create index brand_demand_cache_idx on public.brand_jobs
  (workspace_id, (payload->>'keyword'), (payload->>'country'), (payload->>'language'), updated_at desc)
  where provider='dataforseo' and operation='fashion_demand_v1';

-- A retry retains its original answer even after the shared cache expires.
create table public.brand_demand_requests (
  workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_key uuid not null,
  job_id uuid not null references public.brand_jobs(id) on delete cascade,
  primary key(workspace_id,user_id,request_key)
);
create index brand_demand_requests_job_idx on public.brand_demand_requests(job_id);
alter table public.brand_demand_requests enable row level security;
revoke all on public.brand_demand_requests from public,anon,authenticated;
grant select,insert,delete on public.brand_demand_requests to service_role;

create function public.brand_reserve_demand(
  p_workspace uuid,p_user uuid,p_key uuid,p_query jsonb,p_estimate bigint,p_ceiling bigint,
  p_daily_jobs integer,p_concurrency integer,p_daily_micros bigint,p_live boolean
) returns jsonb language plpgsql set search_path='' as $$
declare job public.brand_jobs; reservation jsonb; is_new boolean := false;
begin
  perform pg_advisory_xact_lock(77190111);
  if not exists (select 1 from public.brand_members where workspace_id=p_workspace and user_id=p_user and role in ('owner','editor')) then
    raise exception 'Workspace access denied';
  end if;
  select j.* into job from public.brand_demand_requests r join public.brand_jobs j on j.id=r.job_id
    where r.workspace_id=p_workspace and r.user_id=p_user and r.request_key=p_key;
  if found then
    if job.payload <> p_query then raise exception 'Request key already used'; end if;
    return jsonb_build_object('fresh',false,'job',to_jsonb(job));
  end if;
  select j.* into job from public.brand_jobs j where j.workspace_id=p_workspace
    and j.provider='dataforseo' and j.operation='fashion_demand_v1'
    and j.payload->>'keyword'=p_query->>'keyword' and j.payload->>'country'=p_query->>'country'
    and j.payload->>'language'=p_query->>'language' and j.payload=p_query
    and (j.state in ('queued','processing','requires_reconciliation')
      or (j.state='completed' and j.result ? 'report' and j.updated_at>now()-interval '7 days'))
    order by j.updated_at desc limit 1;
  if not found then
    reservation := public.brand_reserve_job(p_workspace,p_user,'demand:'||p_key::text,'fashion_demand_v1','dataforseo','research',
      1,p_estimate,p_query,'starter',p_ceiling,p_daily_jobs,p_concurrency,p_daily_micros,0,null,0,p_live);
    select j.* into strict job from public.brand_jobs j where j.id=(reservation->'job'->>'id')::uuid;
    is_new := (reservation->>'fresh')::boolean;
  end if;
  insert into public.brand_demand_requests values(p_workspace,p_user,p_key,job.id);
  return jsonb_build_object('fresh',is_new,'job',to_jsonb(job));
end $$;
revoke all on function public.brand_reserve_demand(uuid,uuid,uuid,jsonb,bigint,bigint,integer,integer,bigint,boolean) from public,anon,authenticated;
grant execute on function public.brand_reserve_demand(uuid,uuid,uuid,jsonb,bigint,bigint,integer,integer,bigint,boolean) to service_role;

-- Record the provider receipt and immutable evidence in the same ledger transaction.
create function public.brand_finish_demand(p_job uuid,p_receipt text,p_state text,p_result jsonb,p_actual bigint)
returns void language plpgsql set search_path='' as $$
declare job public.brand_jobs;
begin
  perform pg_advisory_xact_lock(77190111);
  select * into strict job from public.brand_jobs where id=p_job and operation='fashion_demand_v1' and provider='dataforseo' for update;
  if job.provider_request_id is not null and p_receipt is not null and job.provider_request_id <> p_receipt then
    raise exception 'Conflicting demand receipt';
  end if;
  if p_receipt is not null and length(p_receipt) between 1 and 120 and job.provider_request_id is null then
    update public.brand_jobs set provider_request_id=p_receipt where id=p_job;
  end if;
  perform public.brand_settle_job(p_job,p_state,p_result,p_actual);
end $$;
revoke all on function public.brand_finish_demand(uuid,text,text,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.brand_finish_demand(uuid,text,text,jsonb,bigint) to service_role;

alter table public.brand_growth_events drop constraint brand_growth_events_name_check;
alter table public.brand_growth_events add constraint brand_growth_events_name_check check(name in
  ('brand_product_uploaded','brand_ad_search_performed','brand_demand_researched','brand_generation_started',
   'brand_generation_completed','brand_campaign_exported','brand_checkout_started','brand_test_purchase_completed','brand_live_purchase_completed'));

create or replace function public.brand_record_growth(p_visitor uuid,p_session uuid,p_name text,p_context text) returns boolean
language plpgsql set search_path='' as $$
declare affected integer;
begin
  if p_name not in ('brand_product_uploaded','brand_ad_search_performed','brand_demand_researched','brand_generation_started','brand_campaign_exported','brand_checkout_started') then return false; end if;
  perform 1 from public.growth_sessions where id=p_session and visitor_id=p_visitor for update;
  if not found or (select count(*) from public.brand_growth_events where session_id=p_session)>=250 then return false; end if;
  insert into public.brand_growth_events(name,context_hash,session_id) values(p_name,p_context,p_session) on conflict do nothing;
  get diagnostics affected=row_count;
  return affected=1;
end $$;
