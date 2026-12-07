create table public.brand_growth_events (
  name text not null check(name in ('brand_product_uploaded','brand_ad_search_performed','brand_generation_started','brand_generation_completed','brand_campaign_exported','brand_checkout_started','brand_test_purchase_completed')),
  context_hash text not null check(context_hash ~ '^[0-9a-f]{64}$'),
  session_id uuid not null references public.growth_sessions(id) on delete cascade,
  event_time timestamptz not null default now(),
  primary key(name,context_hash)
);
create index brand_growth_sessions_idx on public.brand_growth_events(session_id,event_time);
create table public.brand_growth_sources (
  session_id uuid primary key references public.growth_sessions(id) on delete cascade,
  source text,medium text,campaign text,referral text
);
alter table public.brand_growth_events enable row level security;
alter table public.brand_growth_sources enable row level security;
revoke all on public.brand_growth_events,public.brand_growth_sources from public,anon,authenticated;
grant select,insert on public.brand_growth_events,public.brand_growth_sources to service_role;

create function public.brand_record_growth(p_visitor uuid,p_session uuid,p_name text,p_context text) returns boolean
language plpgsql set search_path='' as $$
declare affected integer;
begin
  if p_name not in ('brand_product_uploaded','brand_ad_search_performed','brand_generation_started','brand_campaign_exported','brand_checkout_started') then return false; end if;
  perform 1 from public.growth_sessions where id=p_session and visitor_id=p_visitor for update;
  if not found or (select count(*) from public.brand_growth_events where session_id=p_session)>=250 then return false; end if;
  insert into public.brand_growth_events(name,context_hash,session_id) values(p_name,p_context,p_session) on conflict do nothing;
  get diagnostics affected=row_count;
  return affected=1;
end $$;
create function public.brand_complete_growth(p_started text,p_context text) returns boolean language plpgsql set search_path='' as $$
declare affected integer; finished text;
begin
  finished:=case p_started when 'brand_generation_started' then 'brand_generation_completed' when 'brand_checkout_started' then 'brand_test_purchase_completed' end;
  if finished is null then return false; end if;
  insert into public.brand_growth_events(name,context_hash,session_id)
    select finished,p_context,session_id from public.brand_growth_events where name=p_started and context_hash=p_context
    on conflict do nothing;
  get diagnostics affected=row_count;
  return affected=1;
end $$;
create function public.brand_record_source(p_visitor uuid,p_session uuid,p_source text,p_medium text,p_campaign text,p_ref text)
returns void language sql set search_path='' as $$
  insert into public.brand_growth_sources(session_id,source,medium,campaign,referral)
    select id,p_source,p_medium,p_campaign,p_ref from public.growth_sessions where id=p_session and visitor_id=p_visitor and landing ~ '^/brands(/|$)'
    and coalesce(p_source,'') ~ '^[A-Za-z0-9_-]{0,80}$' and coalesce(p_medium,'') ~ '^[A-Za-z0-9_-]{0,80}$'
    and coalesce(p_campaign,'') ~ '^[A-Za-z0-9_-]{0,80}$' and coalesce(p_ref,'') ~ '^[A-Za-z0-9_-]{0,80}$' on conflict do nothing;
$$;
create function public.brand_growth_report() returns jsonb language sql stable set search_path='' as $$
 with events as (
   select name,count(*) n from public.brand_growth_events group by name
   union all select 'brand_landing_page_viewed',count(*) from public.growth_sessions where landing ~ '^/brands(/|$)'
   union all select 'brand_signup_completed',count(*) from public.growth_visitors where landing ~ '^/brands(/|$)' and registered_at is not null
   union all select 'first_generation_activation',count(distinct s.visitor_id) from public.brand_growth_events b join public.growth_sessions s on s.id=b.session_id where b.name='brand_generation_completed'
 ), sources as (
   select a.source,a.medium,a.campaign,a.referral,count(distinct a.session_id) sessions,
     count(distinct e.context_hash) filter(where e.name='brand_test_purchase_completed') test_purchases
     from public.brand_growth_sources a left join public.brand_growth_events e using(session_id) group by a.source,a.medium,a.campaign,a.referral
     order by sessions desc limit 100
 )
 select jsonb_build_object('events',(select jsonb_object_agg(name,n) from events),'sources',coalesce((select jsonb_agg(to_jsonb(s)) from sources s),'[]'));
$$;
do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
 ('brand_record_growth','brand_complete_growth','brand_record_source','brand_growth_report') loop
 execute format('revoke all on function %s from public,anon,authenticated',f);
 execute format('grant execute on function %s to service_role',f);
 end loop;
end $$;
