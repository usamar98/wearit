-- WearIt account and billing data. Amounts are integer USD cents; provider estimates use millionths of a dollar.
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (length(display_name) <= 80),
  stripe_customer_id text unique,
  referral_source text,
  created_at timestamptz not null default now()
);
create table public.subscriptions (
  id text primary key, user_id uuid references auth.users(id) on delete set null,
  plan text not null, status text not null, cancelled_at timestamptz, ends_at timestamptz,
  event_time bigint not null default 0, updated_at timestamptz not null default now()
);
create table public.payment_fulfillments (
  id text primary key, user_id uuid references auth.users(id) on delete set null,
  subscription_id text, payment_intent text, plan text not null, amount_cents int not null check (amount_cents >= 0),
  search_quota int not null check(search_quota>=0), tryon_quota int not null check(tryon_quota>=0),
  starts_at timestamptz not null, ends_at timestamptz, created_at timestamptz not null default now()
);
create table public.stripe_refunds (
  payment_intent text primary key, amount_cents int not null check(amount_cents>=0), updated_at timestamptz not null default now()
);
create table public.stripe_events (
  id text primary key, kind text not null, created_at timestamptz not null default now()
);
create table public.credit_balances (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null, payment_id text references public.payment_fulfillments(id),
  plan text not null, search_quota int not null default 0, tryon_quota int not null default 0,
  used_search int not null default 0 check(used_search>=0), used_tryon int not null default 0 check(used_tryon>=0),
  entitled_ratio numeric not null default 1 check(entitled_ratio between 0 and 1), expires_at timestamptz,
  created_at timestamptz not null default now(), unique(user_id,source_key)
);
create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete set null,
  request_key text not null check(length(request_key) between 1 and 240),
  balance_id uuid references public.credit_balances(id) on delete set null, kind text not null check(kind in ('ai','search','tryon')),
  status text not null default 'reserved' check(status in ('reserved','committed','released')),
  cost_micros bigint not null check(cost_micros>0), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique(user_id, request_key)
);
create table public.usage_events (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete set null,
  event_type text not null, source text, created_at timestamptz not null default now()
);
create table public.app_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create index on public.subscriptions(user_id);
create index on public.payment_fulfillments(user_id,starts_at);
create unique index on public.payment_fulfillments(payment_intent) where payment_intent is not null;
create index on public.credit_transactions(created_at);
create index on public.credit_transactions(user_id,created_at);
create index on public.credit_balances(payment_id);
create index on public.usage_events(user_id,created_at);
create schema if not exists wearit_internal;
revoke all on schema wearit_internal from public, anon, authenticated;
create function wearit_internal.on_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(user_id,referral_source) values(new.id,left(new.raw_user_meta_data->>'wearit_referral',80)) on conflict do nothing;
  return new;
end $$;
create trigger wearit_signup after insert on auth.users for each row execute function wearit_internal.on_signup();
insert into public.profiles(user_id) select id from auth.users on conflict do nothing;

do $$ declare t text; begin
  foreach t in array array['profiles','subscriptions','payment_fulfillments','stripe_refunds','stripe_events','credit_balances','credit_transactions','usage_events','app_settings'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated,public',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
  foreach t in array array['profiles','subscriptions','payment_fulfillments','credit_balances','credit_transactions'] loop
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy wearit_own on public.%I for select to authenticated using ((select auth.uid())=user_id)',t);
  end loop;
end $$;
create table public.share_reports (
  share_id uuid primary key references public.share_links(id) on delete cascade,
  created_at timestamptz not null default now(), reviewed_at timestamptz
);
alter table public.share_reports enable row level security;
revoke all on public.share_reports from anon,authenticated,public;
grant all on public.share_reports to service_role;
create function public.wearit_report_share(p_hash text) returns void language sql set search_path=public,pg_temp as $$
  insert into share_reports(share_id) select id from share_links where token_hash=p_hash and not revoked on conflict do nothing;
$$;
create function public.wearit_moderate(p_share uuid,p_revoke boolean) returns void language plpgsql set search_path=public,pg_temp as $$
begin
  update share_reports set reviewed_at=now() where share_id=p_share and reviewed_at is null;
  if found and p_revoke then update share_links set revoked=true where id=p_share; end if;
end $$;
create function public.wearit_admin_metrics() returns jsonb language sql stable set search_path=public,pg_temp as $$
  select jsonb_build_object('users',(select count(*) from profiles),'paying',(select count(distinct user_id) from payment_fulfillments),
    'subs',(select count(*) from subscriptions where status='active'),'gross',(select coalesce(sum(amount_cents),0) from payment_fulfillments),
    'refunds',(select coalesce(sum(r.amount_cents),0) from stripe_refunds r where exists(select 1 from payment_fulfillments p where p.payment_intent=r.payment_intent)),
    'search',(select count(*) from credit_transactions where kind='search'),'tryon',(select count(*) from credit_transactions where kind='tryon'),
    'completed',(select count(*) from tryon_jobs where status='completed'),'failed',(select count(*) from tryon_jobs where status='failed'),
    'cost',(select coalesce(sum(cost_micros),0) from credit_transactions),'consumed',(select count(*) from credit_transactions where status='committed' and kind<>'ai'),
    'referred',(select count(*) from profiles where referral_source is not null),'referred_paid',(select count(*) from profiles p where p.referral_source is not null and exists(select 1 from payment_fulfillments f where f.user_id=p.user_id)),
    'shares',(select count(*) from share_links),'visits',(select count(*) from usage_events where event_type='share_visit'),'votes',(select count(*) from poll_votes));
$$;
revoke all on function public.wearit_report_share(text),public.wearit_moderate(uuid,boolean),public.wearit_admin_metrics() from public,anon,authenticated;
grant execute on function public.wearit_report_share(text),public.wearit_moderate(uuid,boolean),public.wearit_admin_metrics() to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('wearit-private','wearit-private',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
create policy wearit_read_own_media on storage.objects for select to authenticated
using (bucket_id='wearit-private' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Materialize the currently earned month of a paid invoice. Repeated syncs preserve usage.
create function public.wearit_sync_credits(p_user uuid, p_free int) returns void language plpgsql
set search_path=public,pg_temp set timezone='UTC' as $$
declare f record; period_start timestamptz; period_end timestamptz; month_index int; ratio numeric; k text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 417));
  insert into credit_balances(user_id,source_key,plan,search_quota) values(p_user,'signup','free',p_free) on conflict do nothing;
  for f in select pay.*, coalesce(r.amount_cents,0) as refunded, s.cancelled_at
    from payment_fulfillments pay left join stripe_refunds r on r.payment_intent=pay.payment_intent
    left join subscriptions s on pay.subscription_id=s.id
    where pay.user_id=p_user and pay.starts_at<=now() and (pay.ends_at is null or pay.ends_at>now())
  loop
    ratio:=case when f.amount_cents>0 then greatest(0,1-f.refunded::numeric/f.amount_cents) else 0 end;
    if f.ends_at is null then k:='purchase:'||f.id; period_end:=null;
    else
      month_index:=0;
      if f.plan='annual' then
        while month_index < 11 and f.starts_at+make_interval(months=>month_index+1)<=now() loop month_index:=month_index+1; end loop;
      end if;
      period_start:=f.starts_at+make_interval(months=>month_index);
      period_end:=least(f.ends_at, f.starts_at+make_interval(months=>month_index+1));
      if f.cancelled_at is not null then period_end:=least(period_end,f.cancelled_at); end if;
      k:='period:'||f.subscription_id||':'||extract(epoch from period_start)::bigint;
    end if;
    insert into credit_balances(user_id,source_key,payment_id,plan,search_quota,tryon_quota,expires_at,entitled_ratio)
      values(p_user,k,f.id,f.plan,f.search_quota,f.tryon_quota,period_end,ratio)
      on conflict(user_id,source_key) do update set entitled_ratio=excluded.entitled_ratio, expires_at=excluded.expires_at;
  end loop;
end $$;

-- Serialize cap checks together with reservations. Per-user grant locks also protect concurrent refunds and renewal.
create function public.wearit_reserve(p_user uuid,p_key text,p_kind text,p_cost bigint,p_cap bigint,p_user_cap bigint,p_free int,p_promo boolean)
returns jsonb language plpgsql set search_path=public,pg_temp set timezone='UTC' as $$
declare tx credit_transactions; bucket uuid; global_cost bigint; user_cost bigint; recent int; active_jobs int; cap_override bigint; promo_limit int;
begin
  if p_kind not in ('search','tryon','ai') or p_cost<=0 then raise exception 'Invalid operation'; end if;
  perform pg_advisory_xact_lock(72815618);
  perform wearit_sync_credits(p_user,p_free);
  select * into tx from credit_transactions where user_id=p_user and request_key=p_key;
  if found then
    if tx.kind<>p_kind then raise exception 'Request conflict'; end if;
    return jsonb_build_object('id',tx.id,'fresh',false,'status',tx.status);
  end if;
  select (value#>>'{}')::bigint into cap_override from app_settings where key='daily_cap_micros';
  select coalesce(sum(cost_micros),0),coalesce(sum(cost_micros) filter(where user_id=p_user),0)
    into global_cost,user_cost from credit_transactions where created_at>=date_trunc('day',now());
  select count(*) into recent from credit_transactions where user_id=p_user and created_at>now()-interval '1 minute';
  select count(*) into active_jobs from credit_transactions where user_id=p_user and kind='tryon' and status='reserved';
  if exists(select 1 from app_settings where key='enabled_'||p_kind and value='false'::jsonb) then raise exception 'Feature limit'; end if;
  if recent>=15 or (p_kind='tryon' and active_jobs>=2) or global_cost+p_cost>least(p_cap,coalesce(cap_override,p_cap)) or user_cost+p_cost>p_user_cap
    then raise exception 'Provider limit reached'; end if;
  if p_kind<>'ai' then
    select id into bucket from credit_balances where user_id=p_user and plan<>'promotion' and (expires_at is null or expires_at>now())
      and case when p_kind='search' then floor(search_quota*entitled_ratio)>used_search else floor(tryon_quota*entitled_ratio)>used_tryon end
      order by expires_at asc nulls last,created_at asc limit 1 for update;
    if bucket is null and p_kind='tryon' and p_promo then
      select (value#>>'{}')::int into promo_limit from app_settings where key='daily_promo_quota';
      if coalesce(promo_limit,0)>(select count(*) from credit_transactions t join credit_balances b on b.id=t.balance_id
         where b.plan='promotion' and t.created_at>=date_trunc('day',now())) then
        insert into credit_balances(user_id,source_key,plan,tryon_quota) values(p_user,'promo','promotion',1) on conflict do nothing;
        select id into bucket from credit_balances where user_id=p_user and source_key='promo' and used_tryon=0 for update;
      end if;
    end if;
    if bucket is null then raise exception 'insufficient credits'; end if;
    update credit_balances set used_search=used_search+(p_kind='search')::int,used_tryon=used_tryon+(p_kind='tryon')::int where id=bucket;
  end if;
  insert into credit_transactions(user_id,request_key,balance_id,kind,cost_micros) values(p_user,p_key,bucket,p_kind,p_cost) returning * into tx;
  return jsonb_build_object('id',tx.id,'fresh',true,'status',tx.status);
end $$;

create table public.checkout_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade, plan text not null, attempt_id uuid not null, expires_at timestamptz not null
);
alter table public.checkout_attempts enable row level security;
revoke all on public.checkout_attempts from anon, authenticated, public;
grant all on public.checkout_attempts to service_role;
create function public.wearit_checkout_claim(p_user uuid,p_plan text,p_key uuid) returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare attempt checkout_attempts;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,417));
  select * into attempt from checkout_attempts where user_id=p_user for update;
  if not found or attempt.expires_at<=now() then
    insert into checkout_attempts(user_id,plan,attempt_id,expires_at) values(p_user,p_plan,p_key,now()+interval '1 hour')
      on conflict(user_id) do update set plan=excluded.plan,attempt_id=excluded.attempt_id,expires_at=excluded.expires_at returning * into attempt;
  elsif attempt.plan<>p_plan then raise exception 'Checkout already in progress'; end if;
  return jsonb_build_object('attempt',attempt.attempt_id,'expires',floor(extract(epoch from attempt.expires_at)));
end $$;
revoke all on function public.wearit_checkout_claim(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.wearit_checkout_claim(uuid,text,uuid) to service_role;
create function public.wearit_settle(p_user uuid,p_id uuid,p_status text) returns void language plpgsql set search_path=public,pg_temp as $$
declare tx credit_transactions;
begin
  if p_status not in ('committed','released') then raise exception 'Invalid settlement'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,417));
  select * into strict tx from credit_transactions where id=p_id and user_id=p_user for update;
  if tx.status=p_status then return; end if;
  if tx.status<>'reserved' then raise exception 'Already settled'; end if;
  if p_status='released' then update credit_balances set used_search=used_search-(tx.kind='search')::int,
    used_tryon=used_tryon-(tx.kind='tryon')::int where id=tx.balance_id; end if;
  update credit_transactions set status=p_status,updated_at=now() where id=tx.id;
end $$;

-- Event receipt and effects are one transaction; duplicate Stripe event and purchase identifiers are independent safeguards.
create function public.wearit_billing_event(p_event text,p_type text,p_data jsonb,p_free int) returns void language plpgsql
set search_path=public,pg_temp as $$
declare u uuid:=(p_data->>'user')::uuid; existing text; operation text:=p_data->>'op';
begin
  perform pg_advisory_xact_lock(hashtextextended(coalesce(p_data->>'intent',p_data->>'sub',p_event), 521));
  if u is not null then perform pg_advisory_xact_lock(hashtextextended(u::text,417)); end if;
  insert into stripe_events(id,kind) values(p_event,p_type) on conflict do nothing;
  if not found then return; end if;
  if operation='purchase' then
    insert into payment_fulfillments(id,user_id,subscription_id,payment_intent,plan,amount_cents,search_quota,tryon_quota,starts_at,ends_at)
    values(p_data->>'id',u,p_data->>'sub',p_data->>'intent',p_data->>'plan',(p_data->>'amount')::int,(p_data->>'search')::int,(p_data->>'tryon')::int,
      to_timestamp((p_data->>'start')::bigint),to_timestamp((p_data->>'end')::bigint)) on conflict do nothing;
  elsif operation='subscription' then
    insert into subscriptions(id,user_id,plan,status,cancelled_at,ends_at,event_time)
      values(p_data->>'sub',u,p_data->>'plan',p_data->>'status',to_timestamp((p_data->>'cancelled')::bigint),
        to_timestamp((p_data->>'end')::bigint),(p_data->>'eventTime')::bigint)
    on conflict(id) do update set status=excluded.status,plan=excluded.plan,cancelled_at=excluded.cancelled_at,ends_at=excluded.ends_at,
      event_time=excluded.event_time,updated_at=now() where subscriptions.event_time<=excluded.event_time and subscriptions.status<>'canceled';
  elsif operation='refund' then
    insert into stripe_refunds(payment_intent,amount_cents) values(p_data->>'intent',(p_data->>'amount')::int)
    on conflict(payment_intent) do update set amount_cents=greatest(stripe_refunds.amount_cents,excluded.amount_cents),updated_at=now();
    select user_id into u from payment_fulfillments where payment_intent=p_data->>'intent' limit 1;
  else raise exception 'Unknown billing operation'; end if;
  if u is not null then perform wearit_sync_credits(u,p_free); end if;
end $$;
do $$ declare fn regprocedure; begin
  for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
    ('wearit_sync_credits','wearit_reserve','wearit_settle','wearit_billing_event') loop
    execute format('revoke all on function %s from public,anon,authenticated',fn);
    execute format('grant execute on function %s to service_role',fn);
  end loop;
end $$;
