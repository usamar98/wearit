-- Widen the event allowlist. Historical test purchase events retain their meaning.
alter table public.brand_growth_events drop constraint brand_growth_events_name_check;
alter table public.brand_growth_events add constraint brand_growth_events_name_check check(name in ('brand_product_uploaded','brand_ad_search_performed','brand_generation_started','brand_generation_completed','brand_campaign_exported','brand_checkout_started','brand_test_purchase_completed','brand_live_purchase_completed'));
create function public.brand_complete_live_purchase(p_context text) returns boolean language sql set search_path='' as $$
 with added as (insert into public.brand_growth_events(name,context_hash,session_id)
   select 'brand_live_purchase_completed',p_context,session_id from public.brand_growth_events
   where name='brand_checkout_started' and context_hash=p_context on conflict do nothing returning 1)
 select exists(select 1 from added);
$$;
revoke all on function public.brand_complete_live_purchase(text) from public,anon,authenticated;
grant execute on function public.brand_complete_live_purchase(text) to service_role;

create or replace function public.brand_growth_report() returns jsonb language sql stable set search_path='' as $$
 with events as (
   select name,count(*) n from public.brand_growth_events group by name
   union all select 'brand_landing_page_viewed',count(*) from public.growth_sessions where landing ~ '^/brands(/|$)'
   union all select 'brand_signup_completed',count(*) from public.growth_visitors where landing ~ '^/brands(/|$)' and registered_at is not null
   union all select 'first_generation_activation',count(distinct s.visitor_id) from public.brand_growth_events b join public.growth_sessions s on s.id=b.session_id where b.name='brand_generation_completed'
 ), sources as (
   select a.source,a.medium,a.campaign,a.referral,count(distinct a.session_id) sessions,
     count(distinct e.context_hash) filter(where e.name='brand_test_purchase_completed') test_purchases,
     count(distinct e.context_hash) filter(where e.name='brand_live_purchase_completed') live_purchases
     from public.brand_growth_sources a left join public.brand_growth_events e using(session_id) group by a.source,a.medium,a.campaign,a.referral
     order by sessions desc limit 100
 )
 select jsonb_build_object('events',(select jsonb_object_agg(name,n) from events),'sources',coalesce((select jsonb_agg(to_jsonb(s)) from sources s),'[]'));
$$;
