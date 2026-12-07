-- Retrying an interrupted first visit must not consume a second workspace slot.
alter table public.brand_workspaces add column onboarding_key uuid;
create unique index brand_workspaces_setup_key_idx on public.brand_workspaces(owner_id,onboarding_key)
  where onboarding_key is not null;

create function public.brand_onboard_workspace(
  p_user uuid, p_key uuid, p_name text, p_business_type text, p_output text, p_live boolean default false
) returns uuid language plpgsql set search_path='' as $$
declare workspace uuid;
begin
  if p_key is null or length(trim(p_name)) not between 1 and 100 then raise exception 'Invalid brand name'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,571));
  select w.id into workspace from public.brand_workspaces w where w.owner_id=p_user and w.onboarding_key=p_key;
  if found then return workspace; end if;
  workspace := public.brand_create_workspace(p_user,p_name,p_live);
  update public.brand_workspaces set onboarding_key=p_key where id=workspace;
  insert into public.brand_kits(workspace_id,data) values(workspace,jsonb_strip_nulls(jsonb_build_object(
    'name',trim(p_name),'businessType',p_business_type,'firstOutput',p_output)));
  return workspace;
end $$;

-- Persist the product and its first campaign together. The original photograph
-- remains available for selection if a draft submission is interrupted.
create function public.brand_start_campaign(
  p_workspace uuid, p_user uuid, p_campaign uuid, p_product uuid, p_asset uuid,
  p_name text, p_brief jsonb
) returns uuid language plpgsql set search_path='' as $$
declare existing public.brand_campaigns;
begin
  if not exists(select 1 from public.brand_members where workspace_id=p_workspace and user_id=p_user and role in ('owner','editor'))
    then raise exception 'Workspace access denied'; end if;
  if p_campaign is null or p_product is null or length(trim(p_name)) not between 1 and 120
    then raise exception 'Invalid product'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_campaign::text,679));
  select * into existing from public.brand_campaigns where id=p_campaign;
  if found then
    if existing.workspace_id<>p_workspace or existing.product_id<>p_product then raise exception 'Invalid draft request'; end if;
    return existing.id;
  end if;
  perform 1 from public.brand_assets where workspace_id=p_workspace and id=p_asset and kind='product' and approved for share;
  if not found then raise exception 'Choose an original product photograph from this workspace'; end if;
  insert into public.brand_products(id,workspace_id,name,asset_id) values(p_product,p_workspace,trim(p_name),p_asset);
  insert into public.brand_campaigns(id,workspace_id,product_id,name,brief)
    values(p_campaign,p_workspace,p_product,trim(p_name)||' campaign',p_brief);
  return p_campaign;
end $$;

revoke all on function public.brand_onboard_workspace(uuid,uuid,text,text,text,boolean), public.brand_start_campaign(uuid,uuid,uuid,uuid,uuid,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.brand_onboard_workspace(uuid,uuid,text,text,text,boolean), public.brand_start_campaign(uuid,uuid,uuid,uuid,uuid,text,jsonb)
  to service_role;
