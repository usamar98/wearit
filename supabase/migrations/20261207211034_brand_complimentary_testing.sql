-- Max-tier testing is personal to the verified workspace owner. Existing paid grants remain available to paying members.
create or replace function public.brand_create_workspace(p_user uuid,p_name text,p_live boolean) returns uuid language plpgsql set search_path='' as $$
declare wid uuid; lim integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,571));
  select coalesce(max(workspace_limit),1) into lim from public.brand_entitlements where live_mode=p_live and owner_id=p_user and state='active' and purchased_at<=now() and expires_at>now();
  if public.wearbrief_has_test_access(p_user) then lim:=greatest(lim,10); end if;
  if (select count(*) from public.brand_workspaces where owner_id=p_user)>=lim then raise exception 'Workspace limit reached'; end if;
  insert into public.brand_workspaces(owner_id,name) values(p_user,trim(p_name)) returning id into wid;
  insert into public.brand_members values(wid,p_user,'owner');
  return wid;
end $$;

create or replace function public.brand_reserve_job(p_workspace uuid,p_user uuid,p_key text,p_operation text,p_provider text,p_kind text,p_credits integer,
 p_estimate bigint,p_payload jsonb,p_minimum text,p_ceiling bigint,p_daily_jobs integer,p_concurrency integer,p_daily_micros bigint,
 p_balance_micros bigint,p_balance_at timestamptz,p_reserve_micros bigint,p_live boolean) returns jsonb language plpgsql set search_path='' as $$
declare j public.brand_jobs; e public.brand_entitlements; owner_uuid uuid; used bigint; used_since bigint;
 lim integer; workspace_rank integer; daily_count integer; daily_cost bigint; remaining integer; portion integer; complimentary boolean;
begin
  if p_kind not in ('generation','research') or p_minimum not in ('starter','pro','max') or p_credits<1 or p_estimate<1 then raise exception 'Invalid job'; end if;
  -- One transaction serializes global, per-user and workspace reservations, including release.
  perform pg_advisory_xact_lock(77190111);
  select w.owner_id, (w.owner_id=p_user and m.role='owner') into owner_uuid, complimentary from public.brand_workspaces w join public.brand_members m on m.workspace_id=w.id
    where w.id=p_workspace and m.user_id=p_user and m.role in ('owner','editor');
  if owner_uuid is null then raise exception 'Workspace access denied'; end if;
  complimentary := complimentary and public.wearbrief_has_test_access(p_user);
  perform public.brand_sync_allowances(owner_uuid,p_live);
  select * into j from public.brand_jobs where workspace_id=p_workspace and user_id=p_user and request_key=p_key;
  if found then
    if j.operation<>p_operation or j.provider<>p_provider or j.kind<>p_kind or j.payload<>p_payload then raise exception 'Request key already used'; end if;
    return jsonb_build_object('fresh',false,'job',to_jsonb(j));
  end if;
  if coalesce(p_ceiling,0)<=0 or coalesce(p_daily_jobs,0)<=0 or coalesce(p_concurrency,0)<=0 or coalesce(p_daily_micros,0)<=0 then raise exception 'Provider spending is paused'; end if;
  select max(workspace_limit) into lim from public.brand_entitlements where live_mode=p_live and owner_id=owner_uuid and purchased_at<=now() and expires_at>now() and state='active'
    and array_position(array['starter','pro','max'],plan)>=array_position(array['starter','pro','max'],p_minimum);
  if complimentary then lim:=greatest(lim,10); end if;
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
  -- Sponsored jobs still pass every provider and workspace check and record their cost above.
  if not complimentary then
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
  end if;
  if used+p_estimate>=p_ceiling*0.8 then insert into public.brand_spend_alerts(provider,job_id,reserved_micros,ceiling_micros) values(p_provider,j.id,used+p_estimate,p_ceiling); end if;
  return jsonb_build_object('fresh',true,'job',to_jsonb(j));
end $$;
