-- Keep membership periods and all existing invoice, refund and refill logic intact.
-- Replace in place to retain the service-role-only grants on this RPC.
create or replace function public.brand_open_offer_order(p_owner uuid,p_workspace uuid,p_key uuid,p_offer text,p_price text,
 p_cents integer,p_generation integer,p_research integer,p_workspaces integer,p_live boolean)
returns jsonb language plpgsql set search_path='' as $$
declare
  o public.brand_checkout_orders;
  tier text := 'pro';
  period text := p_offer;
  expected integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,573));
  if not exists(select 1 from public.brand_workspaces w join public.brand_members m on w.id=m.workspace_id
    where w.id=p_workspace and w.owner_id=p_owner and m.user_id=p_owner and m.role='owner') then raise exception 'Workspace access denied'; end if;
  if p_offer in ('lifetime','monthly','yearly') then
    -- Requests from the previous release during a rolling deployment.
    expected := case when p_offer='yearly' then 99000 else 9900 end;
  else
    tier := split_part(p_offer,'_',1);
    period := split_part(p_offer,'_',2);
    if p_offer is null or p_offer <> tier || '_' || period or period not in ('monthly','yearly')
       or not coalesce((tier,p_generation,p_research,p_workspaces) in
          (('starter',150,100,1),('pro',350,500,3),('max',800,1500,10)),false) then
      raise exception 'Invalid membership offer';
    end if;
    expected := (case tier when 'starter' then 1900 when 'pro' then 4900 when 'max' then 9900 end)
      * (case when period='yearly' then 10 else 1 end);
  end if;
  if p_cents is distinct from expected or nullif(trim(p_price),'') is null then raise exception 'Invalid membership offer'; end if;
  if exists(select 1 from public.brand_checkout_orders where owner_id=p_owner and live_mode=p_live
     and subscription_id is not null and not subscription_ended)
    or exists(select 1 from public.brand_entitlements where owner_id=p_owner and live_mode=p_live
      and offer is not null and state='active' and expires_at>now()) then
    raise exception 'An existing business membership already covers this account';
  end if;
  select * into o from public.brand_checkout_orders where owner_id=p_owner and request_key=p_key;
  if found then
    if o.offer is distinct from period or o.plan<>tier or o.list_cents<>expected or o.workspace_id<>p_workspace or o.live_mode<>p_live or o.subscription_ended then
      raise exception 'Request key already used'; end if;
    return to_jsonb(o);
  end if;
  select * into o from public.brand_checkout_orders where owner_id=p_owner and live_mode=p_live and offer is not null
    and subscription_id is null and coalesce(checkout_expires,created_at+interval '24 hours')>now()
    and not exists(select 1 from public.brand_entitlements e where e.order_id=brand_checkout_orders.id)
    order by created_at desc limit 1;
  if found then
    if o.offer=period and o.plan=tier and o.list_cents=expected and o.workspace_id=p_workspace then return to_jsonb(o); end if;
    raise exception 'Another business checkout is already open';
  end if;
  if (select count(*) from public.brand_checkout_orders where owner_id=p_owner and created_at>now()-interval '1 hour')>=12 then
    raise exception 'Checkout limit reached'; end if;
  -- Persist the Stripe session deadline before the external call. A server
  -- crash after creating a session still reserves exactly its possible window.
  insert into public.brand_checkout_orders(owner_id,workspace_id,request_key,plan,offer,price_id,list_cents,generation,research,workspace_limit,live_mode,checkout_expires)
    values(p_owner,p_workspace,p_key,tier,period,p_price,p_cents,p_generation,p_research,p_workspaces,p_live,
      case when p_offer='lifetime' then least(now()+interval '23 hours',
          greatest(timestamptz '2026-12-17 00:00:00+05',now()+interval '31 minutes'))
        else now()+interval '23 hours' end) returning * into o;
  return to_jsonb(o);
end $$;
