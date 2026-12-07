-- Complimentary testing uses the regular reservation, settlement and cost ledgers.
create or replace function public.wearit_sync_credits(p_user uuid, p_free int) returns void language plpgsql
set search_path=public,pg_temp set timezone='UTC' as $$
declare f record; period_start timestamptz; period_end timestamptz; month_index int; ratio numeric; k text;
  test_source text := 'staff-test:' || to_char(now(), 'YYYY-MM');
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 417));
  insert into credit_balances(user_id,source_key,plan,search_quota) values(p_user,'signup','free',p_free) on conflict do nothing;
  -- One Premium allowance per UTC calendar month. Restoring a role keeps prior usage.
  if public.wearbrief_has_test_access(p_user) then
    insert into credit_balances(user_id, source_key, plan, search_quota, tryon_quota, expires_at)
      values (p_user, test_source, 'premium', 100, 60, date_trunc('month', now()) + interval '1 month')
      on conflict (user_id, source_key) do update set entitled_ratio = 1
        where credit_balances.entitled_ratio <> 1;
  else
    update credit_balances set entitled_ratio = 0
      where user_id = p_user and source_key = test_source and entitled_ratio <> 0;
  end if;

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
create or replace function public.wearit_reserve(p_user uuid,p_key text,p_kind text,p_cost bigint,p_cap bigint,p_user_cap bigint,p_free int,p_promo boolean)
returns jsonb language plpgsql set search_path=public,pg_temp set timezone='UTC' as $$
declare tx credit_transactions; bucket uuid; test_bucket uuid; global_cost bigint; user_cost bigint; recent int; active_jobs int; cap_override bigint; promo_limit int;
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
    -- Keep any purchased credits intact throughout complimentary testing.
    select id into test_bucket from credit_balances
      where user_id = p_user and source_key = 'staff-test:' || to_char(now(), 'YYYY-MM')
        and entitled_ratio > 0 and expires_at > now();
    select id into bucket from credit_balances where user_id=p_user and plan<>'promotion' and (expires_at is null or expires_at>now())
      and (test_bucket is null or id = test_bucket)
      and case when p_kind='search' then floor(search_quota*entitled_ratio)>used_search else floor(tryon_quota*entitled_ratio)>used_tryon end
      order by expires_at asc nulls last,created_at asc limit 1 for update;
    if bucket is null and test_bucket is not null then raise exception 'test allowance exhausted'; end if;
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

revoke all on function public.wearit_sync_credits(uuid, int), public.wearit_reserve(uuid, text, text, bigint, bigint, bigint, int, boolean) from public, anon, authenticated;
grant execute on function public.wearit_sync_credits(uuid, int), public.wearit_reserve(uuid, text, text, bigint, bigint, bigint, int, boolean) to service_role;
