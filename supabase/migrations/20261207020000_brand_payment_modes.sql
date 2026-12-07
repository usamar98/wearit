-- Historical business purchases were verified in Stripe test mode. Keep their balances intact.
alter table public.brand_checkout_orders add column live_mode boolean not null default false;
alter table public.brand_entitlements add column live_mode boolean not null default false;

create function public.brand_bind_entitlement_mode() returns trigger language plpgsql set search_path='' as $$
begin
  select live_mode into strict new.live_mode from public.brand_checkout_orders where id=new.id;
  if new.live_mode and left(new.session_id,8) <> 'cs_live_' then raise exception 'Expected live checkout session'; end if;
  return new;
end $$;
revoke all on function public.brand_bind_entitlement_mode() from public,anon,authenticated;
create trigger brand_entitlement_mode before insert on public.brand_entitlements for each row execute function public.brand_bind_entitlement_mode();

create function public.brand_create_workspace(p_user uuid,p_name text,p_live boolean) returns uuid language plpgsql set search_path='' as $$
declare wid uuid; lim integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,571));
  select coalesce(max(workspace_limit),1) into lim from public.brand_entitlements where live_mode=p_live and owner_id=p_user and state='active' and expires_at>now();
  if (select count(*) from public.brand_workspaces where owner_id=p_user)>=lim then raise exception 'Workspace limit reached'; end if;
  insert into public.brand_workspaces(owner_id,name) values(p_user,trim(p_name)) returning id into wid;
  insert into public.brand_members values(wid,p_user,'owner');
  return wid;
end $$;
revoke all on function public.brand_create_workspace(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.brand_create_workspace(uuid,text,boolean) to service_role;

create or replace function public.brand_create_workspace(p_user uuid,p_name text) returns uuid language sql set search_path='' as $$ select public.brand_create_workspace(p_user,p_name,false) $$;

create function public.brand_open_checkout_order(p_owner uuid,p_workspace uuid,p_key uuid,p_plan text,p_price text,p_cents integer,
  p_generation integer,p_research integer,p_workspaces integer,p_live boolean) returns jsonb language plpgsql set search_path='' as $$
declare o public.brand_checkout_orders;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,573));
  if not exists(select 1 from public.brand_workspaces w join public.brand_members m on w.id=m.workspace_id
    where w.id=p_workspace and w.owner_id=p_owner and m.user_id=p_owner and m.role='owner') then raise exception 'Workspace access denied'; end if;
  select * into o from public.brand_checkout_orders where owner_id=p_owner and request_key=p_key;
  if found then
    if o.live_mode<>p_live or o.workspace_id<>p_workspace or o.plan<>p_plan then raise exception 'Request key already used'; end if;
    return to_jsonb(o);
  end if;
  if (select count(*) from public.brand_checkout_orders where owner_id=p_owner and created_at>now()-interval '1 hour')>=12 then
    raise exception 'Checkout limit reached'; end if;
  insert into public.brand_checkout_orders(owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit,live_mode)
    values(p_owner,p_workspace,p_key,p_plan,p_price,p_cents,p_generation,p_research,p_workspaces,p_live) returning * into o;
  return to_jsonb(o);
end $$;
revoke all on function public.brand_open_checkout_order(uuid,uuid,uuid,text,text,integer,integer,integer,integer,boolean) from public,anon,authenticated;
grant execute on function public.brand_open_checkout_order(uuid,uuid,uuid,text,text,integer,integer,integer,integer,boolean) to service_role;

create or replace function public.brand_open_checkout_order(p_owner uuid,p_workspace uuid,p_key uuid,p_plan text,p_price text,p_cents integer,
  p_generation integer,p_research integer,p_workspaces integer) returns jsonb language sql set search_path='' as $$ select public.brand_open_checkout_order(p_owner,p_workspace,p_key,p_plan,p_price,p_cents,p_generation,p_research,p_workspaces,false) $$;

create function public.brand_reserve_job(p_workspace uuid,p_user uuid,p_key text,p_operation text,p_provider text,p_kind text,p_credits integer,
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
  select * into j from public.brand_jobs where workspace_id=p_workspace and user_id=p_user and request_key=p_key;
  if found then
    if j.operation<>p_operation or j.provider<>p_provider or j.kind<>p_kind or j.payload<>p_payload then raise exception 'Request key already used'; end if;
    return jsonb_build_object('fresh',false,'job',to_jsonb(j));
  end if;
  if coalesce(p_ceiling,0)<=0 or coalesce(p_daily_jobs,0)<=0 or coalesce(p_concurrency,0)<=0 or coalesce(p_daily_micros,0)<=0 then raise exception 'Provider spending is paused'; end if;
  select max(workspace_limit) into lim from public.brand_entitlements where live_mode=p_live and owner_id=owner_uuid and expires_at>now() and state='active'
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
  for e in select * from public.brand_entitlements where live_mode=p_live and owner_id=owner_uuid and state='active' and expires_at>now()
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
revoke all on function public.brand_reserve_job(uuid,uuid,text,text,text,text,integer,bigint,jsonb,text,bigint,integer,integer,bigint,bigint,timestamptz,bigint,boolean) from public,anon,authenticated;
grant execute on function public.brand_reserve_job(uuid,uuid,text,text,text,text,integer,bigint,jsonb,text,bigint,integer,integer,bigint,bigint,timestamptz,bigint,boolean) to service_role;

create or replace function public.brand_reserve_job(p_workspace uuid,p_user uuid,p_key text,p_operation text,p_provider text,p_kind text,p_credits integer,
 p_estimate bigint,p_payload jsonb,p_minimum text,p_ceiling bigint,p_daily_jobs integer,p_concurrency integer,p_daily_micros bigint,
 p_balance_micros bigint,p_balance_at timestamptz,p_reserve_micros bigint) returns jsonb language sql set search_path='' as $$ select public.brand_reserve_job(p_workspace,p_user,p_key,p_operation,p_provider,p_kind,p_credits,p_estimate,p_payload,p_minimum,p_ceiling,p_daily_jobs,p_concurrency,p_daily_micros,p_balance_micros,p_balance_at,p_reserve_micros,false) $$;
