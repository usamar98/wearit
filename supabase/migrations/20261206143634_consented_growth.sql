-- All access is through the server. Attribution is created at the first consented public visit.
create table public.growth_visitors (
  id uuid primary key, landing text not null, cluster text not null, channel text not null,
  user_id uuid unique references auth.users(id) on delete cascade,
  first_seen timestamptz not null default now(), registered_at timestamptz
);
create table public.growth_sessions (
  id uuid primary key, visitor_id uuid not null references public.growth_visitors(id) on delete cascade,
  landing text not null, cluster text not null, channel text not null, started_at timestamptz not null default now()
);
create index growth_sessions_visitor on public.growth_sessions(visitor_id);
create table public.growth_events (
  event_key text primary key, session_id uuid not null references public.growth_sessions(id) on delete cascade,
  name text not null, event_time timestamptz not null default now()
);
create index growth_events_session on public.growth_events(session_id);
-- Import daily Web search totals for the verified property, all devices and countries combined.
create table public.growth_search_daily (
  day date not null, page text not null check(page like '/%' and page !~ '[?#]'),
  impressions integer not null check(impressions>=0), clicks integer not null check(clicks between 0 and impressions),
  primary key(day,page)
);
do $$ declare t text; begin
  foreach t in array array['growth_visitors','growth_sessions','growth_events','growth_search_daily'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;

create function public.wearit_growth_event(p_visitor uuid,p_session uuid,p_name text,p_key text,p_page text,p_cluster text,p_channel text)
returns boolean language plpgsql security invoker set search_path = public,pg_temp as $$
declare inserted integer;
begin
  if p_name not in ('landing_visit','tool_result','outfit_builder_used','tryon_started','tryon_completed','search_started','search_completed','outfit_saved','outfit_shared','registration','checkout_started')
    or p_key !~ '^[0-9a-f]{64}$' then return false; end if;
  if p_name='landing_visit' then
    if p_page is null or length(p_page)>120 or p_page !~ '^/[a-z0-9/-]*$' or p_cluster is null or p_channel not in ('organic','direct','referral','campaign') then return false; end if;
    insert into growth_visitors(id,landing,cluster,channel) values(p_visitor,p_page,p_cluster,p_channel) on conflict do nothing;
    insert into growth_sessions(id,visitor_id,landing,cluster,channel) values(p_session,p_visitor,p_page,p_cluster,p_channel) on conflict do nothing;
  end if;
  perform 1 from growth_sessions where id=p_session and visitor_id=p_visitor for update;
  if not found then return false; end if;
  if (select count(*) from growth_events where session_id=p_session)>=250 then return false; end if;
  insert into growth_events(event_key,session_id,name) values(p_key,p_session,p_name) on conflict do nothing;
  get diagnostics inserted=row_count;
  return inserted=1;
end $$;
revoke all on function public.wearit_growth_event(uuid,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.wearit_growth_event(uuid,uuid,text,text,text,text,text) to service_role;

-- New accounts only receive campaign attribution after an opted-in landing is present.
create or replace function wearit_internal.on_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(user_id) values(new.id) on conflict do nothing;
  return new;
end $$;
create function public.wearit_growth_register(p_visitor uuid,p_user uuid,p_source text) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  update growth_visitors set user_id=p_user,registered_at=now() where id=p_visitor and user_id is null;
  if not found then return false; end if;
  update profiles set referral_source=p_source where user_id=p_user and p_source ~ '^[a-zA-Z0-9_-]{1,80}$';
  return true;
end $$;
revoke all on function public.wearit_growth_register(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wearit_growth_register(uuid,uuid,text) to service_role;

create function wearit_internal.erase_referral_on_withdrawal() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.user_id is not null then
    update public.profiles set referral_source=null where user_id=old.user_id and referral_source is not null;
    update auth.users set raw_user_meta_data=raw_user_meta_data-'wearit_referral'
      where id=old.user_id and raw_user_meta_data ? 'wearit_referral';
  end if;
  return old;
end $$;
revoke all on function wearit_internal.erase_referral_on_withdrawal() from public,anon,authenticated;
create trigger wearit_forget_referral after delete on public.growth_visitors
for each row execute function wearit_internal.erase_referral_on_withdrawal();

-- Aggregate each one-to-many ledger independently before joining it to a visitor.
create function public.wearit_growth_report() returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with paid as (
  select v.id visitor,p.id,p.created_at,p.subscription_id,p.plan,
    greatest(p.amount_cents-coalesce(r.amount_cents,0),0) net,
    case when p.plan='premium' then 2 when p.plan in ('annual','basic') then 1 else 0 end tier
  from growth_visitors v join payment_fulfillments p on p.user_id=v.user_id and p.created_at>=v.registered_at and p.amount_cents>0
  left join stripe_refunds r on p.payment_intent=r.payment_intent
), receipts as (
  select visitor,min(created_at) first_paid,count(*) purchases,sum(net) net from paid group by visitor
), subscriptions_paid as (
  select visitor,tier,lag(tier,1,0) over(partition by visitor order by created_at,id) previous_tier from paid where subscription_id is not null
), costs as (
  select v.id visitor, coalesce(sum(t.cost_micros) filter(where t.kind='search'),0) shopping,
    coalesce(sum(t.cost_micros) filter(where t.kind in ('ai','tryon')),0) generation
  from growth_visitors v join credit_transactions t on t.user_id=v.user_id and t.created_at>=v.registered_at and t.status='committed' group by v.id
), cohort as (
  select v.landing,v.cluster,count(*) visitors,count(v.user_id) signups,count(r.visitor) payers,
    coalesce(sum(r.net),0) net_cents,coalesce(sum(c.shopping),0) search_micros,coalesce(sum(c.generation),0) generation_micros
  from growth_visitors v left join receipts r on r.visitor=v.id left join costs c on c.visitor=v.id
  where v.channel='organic' group by v.landing,v.cluster
), sessions as (
  select landing, cluster,count(*) sessions from growth_sessions where channel='organic' group by landing,cluster
), search_data as (
  select page,sum(impressions) impressions,sum(clicks) clicks from growth_search_daily group by page
), landings as (
  select coalesce(c.landing,s.landing,d.page) landing,coalesce(c.cluster,s.cluster) cluster,coalesce(s.sessions,0) sessions,coalesce(c.visitors,0) visitors,coalesce(c.signups,0) signups,coalesce(c.payers,0) payers,coalesce(c.net_cents,0) net_cents,
   coalesce(c.search_micros,0) search_micros,coalesce(c.generation_micros,0) generation_micros,d.impressions,d.clicks
  from cohort c full join sessions s using(landing,cluster) full join search_data d on d.page=coalesce(c.landing,s.landing)
)
select jsonb_build_object('landings',coalesce((select jsonb_agg(to_jsonb(l) order by sessions desc,landing) from landings l),'[]'),
'events',coalesce((select jsonb_object_agg(name,n) from (select name,count(*) n from growth_events group by name) e),'{}'),
'purchases',(select count(*) from paid),'subscription_starts',(select count(*) from subscriptions_paid where previous_tier=0 and tier>0),
'upgrades',(select count(*) from subscriptions_paid where previous_tier>0 and tier>previous_tier),
'returning_customers',(select count(distinct r.visitor) from receipts r join growth_sessions s on s.visitor_id=r.visitor and s.started_at>r.first_paid),
'search_from',(select min(day) from growth_search_daily),'search_to',(select max(day) from growth_search_daily))
$$;
revoke all on function public.wearit_growth_report() from public,anon,authenticated;
grant execute on function public.wearit_growth_report() to service_role;
