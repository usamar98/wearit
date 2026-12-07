-- A checkout owns a membership; each paid invoice funds its own entitlement.
-- Legacy orders retain their existing IDs, expiry dates, balances and ledger.
alter table public.brand_checkout_orders
  add column offer text check (offer in ('lifetime','monthly','yearly')),
  add column subscription_id text unique,
  add column customer_id text,
  add column subscription_ended boolean not null default false;

alter table public.brand_entitlements
  add column order_id uuid references public.brand_checkout_orders(id),
  add column offer text check (offer in ('lifetime','monthly','yearly')),
  add column invoice_id text unique,
  add column credit_period_start timestamptz,
  add column credit_refresh_at timestamptz;
update public.brand_entitlements set order_id=id;
alter table public.brand_entitlements
  alter column order_id set not null,
  drop constraint brand_entitlements_id_fkey,
  drop constraint brand_entitlements_session_id_key,
  alter column session_id drop not null;
create unique index brand_one_time_entitlement_session on public.brand_entitlements(session_id) where invoice_id is null;
create unique index brand_invoice_period on public.brand_entitlements(order_id,purchased_at) where invoice_id is not null;
create index brand_entitlements_order on public.brand_entitlements(order_id);

create or replace function public.brand_bind_entitlement_mode() returns trigger language plpgsql set search_path='' as $$
declare o public.brand_checkout_orders;
begin
  new.order_id := coalesce(new.order_id,new.id);
  select * into strict o from public.brand_checkout_orders where id=new.order_id;
  new.live_mode := o.live_mode;
  new.offer := o.offer;
  if new.owner_id<>o.owner_id or new.plan<>o.plan then raise exception 'Mismatched entitlement owner or plan'; end if;
  if new.invoice_id is null then
    if o.offer in ('monthly','yearly') or new.id<>o.id or new.session_id is null then raise exception 'Expected a one-time purchase'; end if;
    if new.live_mode and left(new.session_id,8)<>'cs_live_' then raise exception 'Expected live checkout session'; end if;
    if o.offer='lifetime' then new.expires_at:='infinity'::timestamptz; end if;
  elsif o.offer is null or o.offer not in ('monthly','yearly') then
    raise exception 'Expected a recurring purchase';
  end if;
  return new;
end $$;

create function public.brand_open_offer_order(p_owner uuid,p_workspace uuid,p_key uuid,p_offer text,p_price text,
 p_cents integer,p_generation integer,p_research integer,p_workspaces integer,p_live boolean)
returns jsonb language plpgsql set search_path='' as $$
declare o public.brand_checkout_orders;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,573));
  if not exists(select 1 from public.brand_workspaces w join public.brand_members m on w.id=m.workspace_id
    where w.id=p_workspace and w.owner_id=p_owner and m.user_id=p_owner and m.role='owner') then raise exception 'Workspace access denied'; end if;
  if p_offer is null or p_offer not in ('lifetime','monthly','yearly')
    or p_cents is distinct from (case when p_offer='yearly' then 99000 else 9900 end)
    or nullif(trim(p_price),'') is null then raise exception 'Invalid membership offer'; end if;
  if exists(select 1 from public.brand_checkout_orders where owner_id=p_owner and live_mode=p_live
     and subscription_id is not null and not subscription_ended)
    or exists(select 1 from public.brand_entitlements where owner_id=p_owner and live_mode=p_live
      and offer is not null and state='active' and expires_at>now()) then
    raise exception 'An existing business membership already covers this account';
  end if;
  select * into o from public.brand_checkout_orders where owner_id=p_owner and request_key=p_key;
  if found then
    if o.offer is distinct from p_offer or o.workspace_id<>p_workspace or o.live_mode<>p_live or o.subscription_ended then
      raise exception 'Request key already used'; end if;
    return to_jsonb(o);
  end if;
  select * into o from public.brand_checkout_orders where owner_id=p_owner and live_mode=p_live and offer is not null
    and subscription_id is null and coalesce(checkout_expires,created_at+interval '24 hours')>now()
    and not exists(select 1 from public.brand_entitlements e where e.order_id=brand_checkout_orders.id)
    order by created_at desc limit 1;
  if found then
    if o.offer=p_offer and o.workspace_id=p_workspace then return to_jsonb(o); end if;
    raise exception 'Another business checkout is already open';
  end if;
  if (select count(*) from public.brand_checkout_orders where owner_id=p_owner and created_at>now()-interval '1 hour')>=12 then
    raise exception 'Checkout limit reached'; end if;
  -- Persist the Stripe session deadline before the external call. A server
  -- crash after creating a session still reserves exactly its possible window.
  insert into public.brand_checkout_orders(owner_id,workspace_id,request_key,plan,offer,price_id,list_cents,generation,research,workspace_limit,live_mode,checkout_expires)
    values(p_owner,p_workspace,p_key,'pro',p_offer,p_price,p_cents,p_generation,p_research,p_workspaces,p_live,
      case when p_offer='lifetime' then least(now()+interval '23 hours',
          greatest(timestamptz '2026-12-17 00:00:00+05',now()+interval '31 minutes'))
        else now()+interval '23 hours' end) returning * into o;
  return to_jsonb(o);
end $$;

create function public.brand_bind_subscription(p_order uuid,p_session text,p_subscription text,p_customer text)
returns void language plpgsql set search_path='' as $$
declare o public.brand_checkout_orders;
begin
  select * into strict o from public.brand_checkout_orders where id=p_order for update;
  if o.offer is null or o.offer not in ('monthly','yearly') or nullif(p_subscription,'') is null or nullif(p_customer,'') is null
     or (o.subscription_id is not null and o.subscription_id<>p_subscription)
     or (o.customer_id is not null and o.customer_id<>p_customer)
     or (p_session is not null and ((o.session_id is not null and o.session_id<>p_session)
       or (o.live_mode and left(p_session,8)<>'cs_live_'))) then raise exception 'Conflicting subscription binding'; end if;
  update public.brand_checkout_orders set session_id=coalesce(session_id,p_session),
    subscription_id=p_subscription,customer_id=p_customer where id=o.id;
end $$;

create function public.brand_end_subscription(p_order uuid,p_subscription text)
returns void language plpgsql set search_path='' as $$
begin
  update public.brand_checkout_orders set subscription_id=p_subscription,subscription_ended=true
    where id=p_order and offer in ('monthly','yearly') and nullif(p_subscription,'') is not null
    and (subscription_id is null or subscription_id=p_subscription);
  if not found then raise exception 'Conflicting subscription binding'; end if;
end $$;

create function public.brand_confirm_invoice(p_order uuid,p_invoice text,p_subscription text,p_intent text,p_customer text,
 p_paid integer,p_start timestamptz,p_end timestamptz)
returns void language plpgsql set search_path='' set timezone='UTC' as $$
declare o public.brand_checkout_orders; e public.brand_entitlements; held boolean; eid uuid;
begin
  if nullif(p_intent,'') is null or nullif(p_invoice,'') is null then raise exception 'Missing invoice payment'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_intent,572));
  perform public.brand_bind_subscription(p_order,null,p_subscription,p_customer);
  select * into strict o from public.brand_checkout_orders where id=p_order;
  if p_paid is null or p_paid<=0 or p_paid>o.list_cents or p_start is null or p_end is null or p_end<=p_start
     or p_end>p_start+(case when o.offer='yearly' then interval '367 days' else interval '32 days' end) then
    raise exception 'Invalid invoice amount or service period'; end if;
  select * into e from public.brand_entitlements where invoice_id=p_invoice;
  if found then
    if e.order_id<>p_order or e.payment_intent<>p_intent or e.amount_paid<>p_paid or e.purchased_at<>p_start or e.expires_at<>p_end
      then raise exception 'Conflicting invoice settlement'; end if;
    return;
  end if;
  if exists(select 1 from public.brand_entitlements where order_id=p_order and purchased_at<p_end and expires_at>p_start)
    then raise exception 'Overlapping paid membership periods'; end if;
  select exists(select 1 from public.brand_payment_holds where payment_intent=p_intent) into held;
  insert into public.brand_entitlements(id,order_id,invoice_id,owner_id,plan,session_id,payment_intent,customer_id,
      amount_paid,state,generation,research,workspace_limit,purchased_at,expires_at,credit_period_start,credit_refresh_at)
    values(gen_random_uuid(),o.id,p_invoice,o.owner_id,o.plan,o.session_id,p_intent,p_customer,p_paid,
      case when held then 'on_hold' else 'active' end,case when held then 0 else o.generation end,
      case when held then 0 else o.research end,o.workspace_limit,p_start,p_end,p_start,
      case when o.offer='yearly' and p_start+interval '1 month'<p_end then p_start+interval '1 month' end) returning id into eid;
  if not held then
    insert into public.brand_credit_ledger(entitlement_id,kind,reason,delta)
      values(eid,'generation','grant',o.generation),(eid,'research','grant',o.research);
  end if;
end $$;

-- Refill only the current month, anchored at the original invoice date. A
-- customer who returns in month five receives month five's balance once.
create function public.brand_sync_allowances(p_owner uuid,p_live boolean)
returns void language plpgsql set search_path='' set timezone='UTC' as $$
declare e public.brand_entitlements; o public.brand_checkout_orders; month_no integer; next_month timestamptz;
  retained integer; next_generation integer; next_research integer;
begin
  perform pg_advisory_xact_lock(77190111);
  for e in select * from public.brand_entitlements where owner_id=p_owner and live_mode=p_live and
    state='active' and offer='yearly' and expires_at>now() and credit_refresh_at<=now() order by id for update loop
    select * into strict o from public.brand_checkout_orders where id=e.order_id;
    select max(n) into month_no from generate_series(1,11) n where e.purchased_at+make_interval(months=>n)<=now();
    next_month:=e.purchased_at+make_interval(months=>month_no+1);
    select approved_retained_cents into retained from public.brand_payment_reviews where entitlement_id=e.id
      order by reviewed_hold_count desc limit 1;
    next_generation:=(o.generation::bigint*coalesce(retained,e.amount_paid)/e.amount_paid)::integer;
    next_research:=(o.research::bigint*coalesce(retained,e.amount_paid)/e.amount_paid)::integer;
    update public.brand_entitlements set credit_period_start=e.purchased_at+make_interval(months=>month_no),
      credit_refresh_at=case when month_no<11 and next_month<e.expires_at then next_month end,
      generation=next_generation,research=next_research where id=e.id;
    insert into public.brand_credit_ledger(entitlement_id,kind,reason,delta) values
      (e.id,'generation','revoke',-e.generation),(e.id,'research','revoke',-e.research),
      (e.id,'generation','grant',next_generation),(e.id,'research','grant',next_research);
  end loop;
end $$;

-- Existing entry points also gate future billing periods and refresh before reserving.
create or replace function public.brand_create_workspace(p_user uuid,p_name text,p_live boolean) returns uuid language plpgsql set search_path='' as $$
declare wid uuid; lim integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,571));
  select coalesce(max(workspace_limit),1) into lim from public.brand_entitlements where live_mode=p_live and owner_id=p_user and state='active' and purchased_at<=now() and expires_at>now();
  if (select count(*) from public.brand_workspaces where owner_id=p_user)>=lim then raise exception 'Workspace limit reached'; end if;
  insert into public.brand_workspaces(owner_id,name) values(p_user,trim(p_name)) returning id into wid;
  insert into public.brand_members values(wid,p_user,'owner');
  return wid;
end $$;

create or replace function public.brand_reserve_job(p_workspace uuid,p_user uuid,p_key text,p_operation text,p_provider text,p_kind text,p_credits integer,
 p_estimate bigint,p_payload jsonb,p_minimum text,p_ceiling bigint,p_daily_jobs integer,p_concurrency integer,p_daily_micros bigint,
 p_balance_micros bigint,p_balance_at timestamptz,p_reserve_micros bigint,p_live boolean) returns jsonb language plpgsql set search_path='' as $$
declare j public.brand_jobs; e public.brand_entitlements; owner_uuid uuid; used bigint; used_since bigint;
 lim integer; workspace_rank integer; daily_count integer; daily_cost bigint; remaining integer; portion integer;
begin
  if p_kind not in ('generation','research') or p_minimum not in ('starter','pro','max') or p_credits<1 or p_estimate<1 then raise exception 'Invalid job'; end if;
  -- One transaction serializes global, per-user and workspace reservations, including release.
  perform pg_advisory_xact_lock(77190111);
  select w.owner_id into owner_uuid from public.brand_workspaces w join public.brand_members m on m.workspace_id=w.id
    where w.id=p_workspace and m.user_id=p_user and m.role in ('owner','editor');
  if owner_uuid is null then raise exception 'Workspace access denied'; end if;
  perform public.brand_sync_allowances(owner_uuid,p_live);
  select * into j from public.brand_jobs where workspace_id=p_workspace and user_id=p_user and request_key=p_key;
  if found then
    if j.operation<>p_operation or j.provider<>p_provider or j.kind<>p_kind or j.payload<>p_payload then raise exception 'Request key already used'; end if;
    return jsonb_build_object('fresh',false,'job',to_jsonb(j));
  end if;
  if coalesce(p_ceiling,0)<=0 or coalesce(p_daily_jobs,0)<=0 or coalesce(p_concurrency,0)<=0 or coalesce(p_daily_micros,0)<=0 then raise exception 'Provider spending is paused'; end if;
  select max(workspace_limit) into lim from public.brand_entitlements where live_mode=p_live and owner_id=owner_uuid and purchased_at<=now() and expires_at>now() and state='active'
    and array_position(array['starter','pro','max'],plan)>=array_position(array['starter','pro','max'],p_minimum);
  if lim is null then raise exception 'A qualifying active brand plan is required'; end if;
  select n into workspace_rank from (select id,row_number() over (order by created_at,id) n from public.brand_workspaces where owner_id=owner_uuid) ranked where id=p_workspace;
  if workspace_rank>lim then raise exception 'Workspace exceeds current plan limit'; end if;
  if (select count(*) from public.brand_jobs where user_id=p_user and state in ('queued','processing','requires_reconciliation'))>=p_concurrency then raise exception 'Concurrent job limit reached'; end if;
  select count(*),coalesce(sum(case when state='failed' then 0 else coalesce(actual_micros,estimate_micros) end),0) into daily_count,daily_cost
    from public.brand_jobs where user_id=p_user and kind=p_kind and created_at>now()-interval '24 hours';
  if daily_count>=p_daily_jobs or daily_cost+p_estimate>p_daily_micros then raise exception 'Daily usage limit reached'; end if;
  select coalesce(sum(coalesce(actual_micros,estimate_micros)),0),
    coalesce(sum(coalesce(actual_micros,estimate_micros)) filter(where updated_at>=p_balance_at or state in ('queued','processing','requires_reconciliation')),0)
    into used,used_since from public.brand_jobs where provider=p_provider and state<>'failed';
  if used+p_estimate>p_ceiling then raise exception 'Provider spending ceiling reached'; end if;
  if p_provider='fal' and (coalesce(p_balance_micros,0)<=0 or p_balance_at is null or p_balance_at>now() or p_balance_at<now()-interval '24 hours'
    or p_reserve_micros is null or p_reserve_micros<8000000 or used_since+p_estimate>p_balance_micros-p_reserve_micros) then raise exception 'Verify provider balance and reserve'; end if;
  insert into public.brand_jobs(workspace_id,user_id,request_key,operation,provider,kind,credits,estimate_micros,payload)
    values(p_workspace,p_user,p_key,p_operation,p_provider,p_kind,p_credits,p_estimate,p_payload) returning * into j;
  remaining:=p_credits;
  for e in select * from public.brand_entitlements where live_mode=p_live and owner_id=owner_uuid and state='active' and purchased_at<=now() and expires_at>now()
    order by expires_at,id for update loop
    portion:=least(remaining,case when p_kind='generation' then e.generation else e.research end);
    if portion>0 then
      update public.brand_entitlements set generation=generation-case when p_kind='generation' then portion else 0 end,
        research=research-case when p_kind='research' then portion else 0 end where id=e.id;
      insert into public.brand_credit_ledger(entitlement_id,job_id,kind,reason,delta) values(e.id,j.id,p_kind,'reserve',-portion);
      remaining:=remaining-portion;
    end if;
    exit when remaining=0;
  end loop;
  if remaining>0 then raise exception 'Insufficient brand credits'; end if;
  if used+p_estimate>=p_ceiling*0.8 then insert into public.brand_spend_alerts(provider,job_id,reserved_micros,ceiling_micros) values(p_provider,j.id,used+p_estimate,p_ceiling); end if;
  return jsonb_build_object('fresh',true,'job',to_jsonb(j));
end $$;

-- Keep refunds and failed-job releases within their original billing window.
create or replace function public.brand_review_payment(p_entitlement uuid,p_review uuid,p_expected_holds integer,p_retained_cents integer,p_operator text,p_evidence text)
returns void language plpgsql set search_path='' as $$
declare e public.brand_entitlements; o public.brand_checkout_orders; hold_count integer;
  consumed_generation bigint; consumed_research bigint; generation_left integer; research_left integer;
  prior public.brand_payment_reviews;
begin
  perform pg_advisory_xact_lock(77190111);
  select * into strict e from public.brand_entitlements where id=p_entitlement;
  perform pg_advisory_xact_lock(hashtextextended(e.payment_intent,572));
  select * into strict e from public.brand_entitlements where id=p_entitlement for update;
  select * into prior from public.brand_payment_reviews where id=p_review;
  if found then
    if prior.entitlement_id<>e.id or prior.approved_retained_cents<>p_retained_cents or prior.reviewed_hold_count<>p_expected_holds
      or prior.operator_ref<>p_operator or prior.evidence_ref<>p_evidence then raise exception 'Conflicting review key'; end if;
    return;
  end if;
  if e.state<>'on_hold' or p_retained_cents<0 or p_retained_cents>e.amount_paid then raise exception 'Invalid review of held purchase'; end if;
  select count(*) into hold_count from public.brand_payment_holds where payment_intent=e.payment_intent;
  if hold_count<>p_expected_holds or hold_count<1 then raise exception 'Review all current payment holds'; end if;
  select * into strict o from public.brand_checkout_orders where id=e.order_id;
  select coalesce(sum(-l.delta) filter(where l.kind='generation'),0),coalesce(sum(-l.delta) filter(where l.kind='research'),0)
    into consumed_generation,consumed_research from public.brand_credit_ledger l join public.brand_jobs j on j.id=l.job_id
    where l.entitlement_id=e.id and l.created_at>=coalesce(e.credit_period_start,'-infinity'::timestamptz) and l.reason='reserve' and j.state<>'failed';
  generation_left:=greatest(0,o.generation::bigint*p_retained_cents/e.amount_paid-consumed_generation);
  research_left:=greatest(0,o.research::bigint*p_retained_cents/e.amount_paid-consumed_research);
  update public.brand_entitlements set state=case when p_retained_cents=0 then 'on_hold' else 'active' end,
    generation=generation_left,research=research_left where id=e.id;
  insert into public.brand_payment_reviews values(p_review,e.id,p_retained_cents,hold_count,p_operator,p_evidence,generation_left,research_left,now());
  if p_retained_cents>0 then
    insert into public.brand_credit_ledger(entitlement_id,kind,reason,delta)
      values(e.id,'generation','restore',generation_left),(e.id,'research','restore',research_left);
  end if;
end $$;

create or replace function public.brand_settle_job(p_job uuid,p_state text,p_result jsonb,p_actual bigint) returns void language plpgsql set search_path='' as $$
declare j public.brand_jobs; alloc public.brand_credit_ledger; valid boolean; released integer;
  adjusted_limit bigint; other_usage bigint; available integer;
begin
  if p_state not in ('failed','completed','requires_reconciliation') or p_actual<0 or (p_state='failed' and coalesce(p_actual,0)<>0) then raise exception 'Invalid settlement'; end if;
  perform pg_advisory_xact_lock(77190111);
  select * into strict j from public.brand_jobs where id=p_job for update;
  if j.state in ('completed','failed') then
    if j.state<>p_state then raise exception 'Conflicting final settlement'; end if;
    return;
  end if;
  if p_state='requires_reconciliation' then
    update public.brand_jobs set state=p_state,result=p_result,actual_micros=greatest(j.estimate_micros,j.actual_micros,p_actual),updated_at=now() where id=j.id;
    return;
  end if;
  for alloc in select * from public.brand_credit_ledger where job_id=j.id and reason='reserve' order by entitlement_id loop
    select state='active' and alloc.created_at>=coalesce(credit_period_start,'-infinity'::timestamptz),case when j.kind='generation' then generation else research end into valid,available
      from public.brand_entitlements where id=alloc.entitlement_id for update;
    if p_state='failed' and valid then
      released:=-alloc.delta;
      select (case when j.kind='generation' then o.generation else o.research end)::bigint*r.approved_retained_cents/e.amount_paid
        into adjusted_limit from public.brand_payment_reviews r join public.brand_entitlements e on e.id=r.entitlement_id
        join public.brand_checkout_orders o on o.id=e.order_id where e.id=alloc.entitlement_id order by r.reviewed_hold_count desc limit 1;
      if found then
        select coalesce(sum(-l.delta),0) into other_usage from public.brand_credit_ledger l join public.brand_jobs k on k.id=l.job_id
          where l.entitlement_id=alloc.entitlement_id and l.created_at>=coalesce((select credit_period_start from public.brand_entitlements where id=alloc.entitlement_id),'-infinity'::timestamptz) and l.reason='reserve' and l.kind=j.kind and k.id<>j.id and k.state<>'failed';
        released:=greatest(0,least(released,adjusted_limit-other_usage-available));
      end if;
      update public.brand_entitlements set generation=generation+case when j.kind='generation' then released else 0 end,
        research=research+case when j.kind='research' then released else 0 end where id=alloc.entitlement_id;
      insert into public.brand_credit_ledger(entitlement_id,job_id,kind,reason,delta) values(alloc.entitlement_id,j.id,j.kind,'release',released);
    else
      insert into public.brand_credit_ledger(entitlement_id,job_id,kind,reason,delta) values(alloc.entitlement_id,j.id,j.kind,'settle',0);
    end if;
  end loop;
  update public.brand_jobs set state=p_state,result=p_result,actual_micros=case when p_state='failed' then 0 else coalesce(p_actual,j.actual_micros,j.estimate_micros) end,updated_at=now() where id=j.id;
end $$;
-- All payment mutation and allowance routines are service-role only.
do $privileges$
declare fn regprocedure;
begin
  for fn in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('brand_open_offer_order','brand_bind_subscription',
      'brand_end_subscription','brand_confirm_invoice','brand_sync_allowances') loop
    execute format('revoke all on function %s from public,anon,authenticated',fn);
    execute format('grant execute on function %s to service_role',fn);
  end loop;
end $privileges$;
