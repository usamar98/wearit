-- Business funds are independent of consumer credit wallets. Only server RPCs mutate them.
create table public.brand_workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create index brand_workspaces_owner_idx on public.brand_workspaces(owner_id,created_at,id);
create table public.brand_members (
  workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('owner','editor','viewer')),
  primary key(workspace_id,user_id)
);
create index brand_members_user_idx on public.brand_members(user_id);
create function public.brand_is_member(p_workspace uuid) returns boolean language sql stable security definer
set search_path = '' as $$ select exists(select 1 from public.brand_members m where m.workspace_id=p_workspace and m.user_id=(select auth.uid())) $$;
create table public.brand_checkout_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  workspace_id uuid not null references public.brand_workspaces(id),
  request_key uuid not null,
  plan text not null check (plan in ('starter','pro','max')),
  price_id text not null, list_cents integer not null check(list_cents>0),
  generation integer not null check(generation>0), research integer not null check(research>0),
  workspace_limit integer not null check(workspace_limit between 1 and 100),
  session_id text unique, checkout_url text, checkout_expires timestamptz,
  created_at timestamptz not null default now(),
  unique(owner_id,request_key)
);
create table public.brand_entitlements (
  id uuid primary key references public.brand_checkout_orders(id),
  owner_id uuid not null references auth.users(id), plan text not null,
  session_id text not null unique, payment_intent text not null unique, customer_id text,
  amount_paid integer not null check(amount_paid>0),
  state text not null check(state in ('active','on_hold')),
  generation integer not null check(generation>=0), research integer not null check(research>=0),
  workspace_limit integer not null, purchased_at timestamptz not null, expires_at timestamptz not null
);
create index brand_entitlements_owner_idx on public.brand_entitlements(owner_id,state,expires_at);
create table public.brand_payment_holds (
  event_id text primary key, payment_intent text not null, reason text not null, created_at timestamptz not null default now()
);
create index brand_payment_holds_intent_idx on public.brand_payment_holds(payment_intent);
create table public.brand_payment_reviews (
  id uuid primary key, entitlement_id uuid not null references public.brand_entitlements(id),
  approved_retained_cents integer not null check(approved_retained_cents>=0),
  reviewed_hold_count integer not null check(reviewed_hold_count>0),
  operator_ref text not null check(length(trim(operator_ref)) between 1 and 120),
  evidence_ref text not null check(length(trim(evidence_ref)) between 1 and 250),
  generation_restored integer not null, research_restored integer not null,
  unique(entitlement_id,reviewed_hold_count),
  created_at timestamptz not null default now()
);
create table public.brand_jobs (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.brand_workspaces(id),
  user_id uuid not null references auth.users(id), request_key text not null check(length(request_key) between 1 and 200),
  operation text not null, provider text not null check(provider in ('fal','scrapecreators','gemini')),
  kind text not null check(kind in ('generation','research')), credits integer not null check(credits>0),
  estimate_micros bigint not null check(estimate_micros>0), actual_micros bigint check(actual_micros>=0),
  state text not null default 'queued' check(state in ('queued','processing','completed','failed','requires_reconciliation')),
  provider_request_id text, payload jsonb not null default '{}', result jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(workspace_id,user_id,request_key), unique(provider,provider_request_id)
);
create index brand_jobs_user_usage_idx on public.brand_jobs(user_id,kind,created_at);
create index brand_jobs_provider_usage_idx on public.brand_jobs(provider,state);
create table public.brand_credit_ledger (
  id bigint generated always as identity primary key,
  entitlement_id uuid not null references public.brand_entitlements(id),
  job_id uuid references public.brand_jobs(id), kind text not null check(kind in ('generation','research')),
  reason text not null check(reason in ('grant','reserve','release','settle','revoke','restore')), delta integer not null,
  created_at timestamptz not null default now(), unique(entitlement_id,job_id,kind,reason)
);
create index brand_ledger_entitlement_idx on public.brand_credit_ledger(entitlement_id);
create table public.brand_spend_alerts (
  id bigint generated always as identity primary key, provider text not null, job_id uuid references public.brand_jobs(id),
  reserved_micros bigint not null, ceiling_micros bigint not null, created_at timestamptz not null default now()
);
alter table public.brand_workspaces enable row level security;
alter table public.brand_members enable row level security;
alter table public.brand_checkout_orders enable row level security;
alter table public.brand_entitlements enable row level security;
alter table public.brand_payment_holds enable row level security;
alter table public.brand_payment_reviews enable row level security;
alter table public.brand_jobs enable row level security;
alter table public.brand_credit_ledger enable row level security;
alter table public.brand_spend_alerts enable row level security;
revoke all on public.brand_workspaces,public.brand_members,public.brand_checkout_orders,public.brand_entitlements,public.brand_payment_holds,public.brand_jobs,public.brand_credit_ledger,public.brand_spend_alerts from public,anon,authenticated;
revoke all on public.brand_payment_reviews from public,anon,authenticated,service_role;
grant select,insert on public.brand_payment_reviews to service_role;
grant select on public.brand_workspaces,public.brand_members,public.brand_jobs to authenticated;
grant select,insert,update,delete on public.brand_workspaces,public.brand_members,public.brand_checkout_orders,public.brand_entitlements,public.brand_payment_holds,public.brand_jobs to service_role;
revoke all on public.brand_credit_ledger,public.brand_spend_alerts from service_role;
grant select,insert on public.brand_credit_ledger,public.brand_spend_alerts to service_role;
grant usage,select on sequence public.brand_credit_ledger_id_seq,public.brand_spend_alerts_id_seq to service_role;
create policy brand_workspace_access on public.brand_workspaces for select to authenticated using(public.brand_is_member(id));
create policy brand_member_access on public.brand_members for select to authenticated using(public.brand_is_member(workspace_id));
create policy brand_job_access on public.brand_jobs for select to authenticated using(public.brand_is_member(workspace_id));
revoke all on function public.brand_is_member(uuid) from public,anon;
grant execute on function public.brand_is_member(uuid) to authenticated,service_role;

create function public.brand_create_workspace(p_user uuid,p_name text) returns uuid language plpgsql set search_path='' as $$
declare wid uuid; lim integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,571));
  select coalesce(max(workspace_limit),1) into lim from public.brand_entitlements where owner_id=p_user and state='active' and expires_at>now();
  if (select count(*) from public.brand_workspaces where owner_id=p_user)>=lim then raise exception 'Workspace limit reached'; end if;
  insert into public.brand_workspaces(owner_id,name) values(p_user,trim(p_name)) returning id into wid;
  insert into public.brand_members values(wid,p_user,'owner');
  return wid;
end $$;

create function public.brand_open_checkout_order(p_owner uuid,p_workspace uuid,p_key uuid,p_plan text,p_price text,p_cents integer,
  p_generation integer,p_research integer,p_workspaces integer) returns jsonb language plpgsql set search_path='' as $$
declare o public.brand_checkout_orders;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,573));
  if not exists(select 1 from public.brand_workspaces w join public.brand_members m on w.id=m.workspace_id
    where w.id=p_workspace and w.owner_id=p_owner and m.user_id=p_owner and m.role='owner') then raise exception 'Workspace access denied'; end if;
  select * into o from public.brand_checkout_orders where owner_id=p_owner and request_key=p_key;
  if found then
    if o.workspace_id<>p_workspace or o.plan<>p_plan then raise exception 'Request key already used'; end if;
    return to_jsonb(o);
  end if;
  if (select count(*) from public.brand_checkout_orders where owner_id=p_owner and created_at>now()-interval '1 hour')>=12 then
    raise exception 'Checkout limit reached'; end if;
  insert into public.brand_checkout_orders(owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit)
    values(p_owner,p_workspace,p_key,p_plan,p_price,p_cents,p_generation,p_research,p_workspaces) returning * into o;
  return to_jsonb(o);
end $$;

create function public.brand_confirm_payment(p_order uuid,p_session text,p_intent text,p_customer text,p_paid integer,p_purchased timestamptz)
returns void language plpgsql set search_path='' as $$
declare o public.brand_checkout_orders; held boolean; inserted uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_intent,572));
  select * into strict o from public.brand_checkout_orders where id=p_order;
  if p_paid<=0 or p_paid>o.list_cents then raise exception 'Invalid settlement amount'; end if;
  select exists(select 1 from public.brand_payment_holds where payment_intent=p_intent) into held;
  insert into public.brand_entitlements values(o.id,o.owner_id,o.plan,p_session,p_intent,p_customer,p_paid,case when held then 'on_hold' else 'active' end,
    case when held then 0 else o.generation end,case when held then 0 else o.research end,o.workspace_limit,p_purchased,p_purchased+interval '365 days')
  on conflict (id) do nothing returning id into inserted;
  if inserted is not null and not held then
    insert into public.brand_credit_ledger(entitlement_id,kind,reason,delta) values(o.id,'generation','grant',o.generation),(o.id,'research','grant',o.research);
  end if;
end $$;

-- Any refund (including a partial refund) or dispute places the purchase on hold for review.
-- Retaining the event also blocks grants when webhooks arrive out of order.
create function public.brand_hold_payment(p_event text,p_intent text,p_reason text) returns void language plpgsql set search_path='' as $$
declare e public.brand_entitlements;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_intent,572));
  insert into public.brand_payment_holds(event_id,payment_intent,reason) values(p_event,p_intent,p_reason) on conflict do nothing;
  if not found then return; end if;
  select * into e from public.brand_entitlements where payment_intent=p_intent and state='active' for update;
  if found then
    update public.brand_entitlements set state='on_hold',generation=0,research=0 where id=e.id;
    insert into public.brand_credit_ledger(entitlement_id,kind,reason,delta) values(e.id,'generation','revoke',-e.generation),(e.id,'research','revoke',-e.research);
  end if;
end $$;

-- An operator may close a verified refund/dispute after reviewing the charge,
-- every hold event and outstanding job usage. There is no public API for this.
create function public.brand_review_payment(p_entitlement uuid,p_review uuid,p_expected_holds integer,p_retained_cents integer,p_operator text,p_evidence text)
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
  select * into strict o from public.brand_checkout_orders where id=e.id;
  select coalesce(sum(-l.delta) filter(where l.kind='generation'),0),coalesce(sum(-l.delta) filter(where l.kind='research'),0)
    into consumed_generation,consumed_research from public.brand_credit_ledger l join public.brand_jobs j on j.id=l.job_id
    where l.entitlement_id=e.id and l.reason='reserve' and j.state<>'failed';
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

create function public.brand_reserve_job(p_workspace uuid,p_user uuid,p_key text,p_operation text,p_provider text,p_kind text,p_credits integer,
 p_estimate bigint,p_payload jsonb,p_minimum text,p_ceiling bigint,p_daily_jobs integer,p_concurrency integer,p_daily_micros bigint,
 p_balance_micros bigint,p_balance_at timestamptz,p_reserve_micros bigint)
returns jsonb language plpgsql set search_path='' as $$
declare j public.brand_jobs; e public.brand_entitlements; owner_uuid uuid; used bigint; used_since bigint;
 lim integer; workspace_rank integer; daily_count integer; daily_cost bigint; remaining integer; portion integer;
begin
  if p_kind not in ('generation','research') or p_minimum not in ('starter','pro','max') or p_credits<1 or p_estimate<1 then raise exception 'Invalid job'; end if;
  -- One transaction serializes global, per-user and workspace reservations, including release.
  perform pg_advisory_xact_lock(77190111);
  select w.owner_id into owner_uuid from public.brand_workspaces w join public.brand_members m on m.workspace_id=w.id
    where w.id=p_workspace and m.user_id=p_user and m.role in ('owner','editor');
  if owner_uuid is null then raise exception 'Workspace access denied'; end if;
  select * into j from public.brand_jobs where workspace_id=p_workspace and user_id=p_user and request_key=p_key;
  if found then
    if j.operation<>p_operation or j.provider<>p_provider or j.kind<>p_kind or j.payload<>p_payload then raise exception 'Request key already used'; end if;
    return jsonb_build_object('fresh',false,'job',to_jsonb(j));
  end if;
  if coalesce(p_ceiling,0)<=0 or coalesce(p_daily_jobs,0)<=0 or coalesce(p_concurrency,0)<=0 or coalesce(p_daily_micros,0)<=0 then raise exception 'Provider spending is paused'; end if;
  select max(workspace_limit) into lim from public.brand_entitlements where owner_id=owner_uuid and expires_at>now() and state='active'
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
  for e in select * from public.brand_entitlements where owner_id=owner_uuid and state='active' and expires_at>now()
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

create function public.brand_submit_job(p_job uuid,p_request text) returns void language plpgsql set search_path='' as $$
declare j public.brand_jobs;
begin
  if nullif(trim(p_request),'') is null then raise exception 'Provider identifier required'; end if;
  select * into strict j from public.brand_jobs where id=p_job for update;
  if j.provider_request_id is not null and j.provider_request_id<>p_request then raise exception 'Conflicting provider request'; end if;
  update public.brand_jobs set provider_request_id=p_request,state=case when state='queued' then 'processing' else state end,updated_at=now() where id=p_job;
end $$;

create function public.brand_settle_job(p_job uuid,p_state text,p_result jsonb,p_actual bigint) returns void language plpgsql set search_path='' as $$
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
    select state='active',case when j.kind='generation' then generation else research end into valid,available
      from public.brand_entitlements where id=alloc.entitlement_id for update;
    if p_state='failed' and valid then
      released:=-alloc.delta;
      select (case when j.kind='generation' then o.generation else o.research end)::bigint*r.approved_retained_cents/e.amount_paid
        into adjusted_limit from public.brand_payment_reviews r join public.brand_entitlements e on e.id=r.entitlement_id
        join public.brand_checkout_orders o on o.id=e.id where e.id=alloc.entitlement_id order by r.reviewed_hold_count desc limit 1;
      if found then
        select coalesce(sum(-l.delta),0) into other_usage from public.brand_credit_ledger l join public.brand_jobs k on k.id=l.job_id
          where l.entitlement_id=alloc.entitlement_id and l.reason='reserve' and l.kind=j.kind and k.id<>j.id and k.state<>'failed';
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

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
    ('brand_create_workspace','brand_open_checkout_order','brand_confirm_payment','brand_hold_payment','brand_review_payment','brand_reserve_job','brand_submit_job','brand_settle_job') loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
end $$;
