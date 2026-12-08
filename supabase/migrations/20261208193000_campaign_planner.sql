alter table public.brand_campaigns
  add column planner jsonb,
  add column planner_revision integer not null default 0,
  add column planner_mutation uuid;

create function public.brand_save_campaign_plan(
  p_workspace uuid, p_user uuid, p_campaign uuid, p_product uuid, p_name text,
  p_brief jsonb, p_plan jsonb, p_revision integer, p_mutation uuid
) returns integer language plpgsql set search_path='' as $$
declare saved integer;
begin
  if not exists (select 1 from public.brand_members where workspace_id=p_workspace and user_id=p_user and role in ('owner','editor'))
    or not exists (select 1 from public.brand_products where workspace_id=p_workspace and id=p_product)
    then return null; end if;
  if p_revision=-1 then
    insert into public.brand_campaigns(id,workspace_id,product_id,name,brief,planner,planner_revision,planner_mutation)
      values(p_campaign,p_workspace,p_product,p_name,p_brief,p_plan,1,p_mutation)
      on conflict(id) do nothing returning planner_revision into saved;
  else
    update public.brand_campaigns set name=p_name,
      brief=brief || p_brief, planner=p_plan, planner_revision=planner_revision+1,planner_mutation=p_mutation,updated_at=now()
      where workspace_id=p_workspace and id=p_campaign and product_id=p_product and planner_revision=p_revision
      returning planner_revision into saved;
  end if;
  if saved is null then
    select planner_revision into saved from public.brand_campaigns where workspace_id=p_workspace and id=p_campaign
      and product_id=p_product and planner_mutation=p_mutation;
  end if;
  return saved;
end $$;
revoke all on function public.brand_save_campaign_plan(uuid,uuid,uuid,uuid,text,jsonb,jsonb,integer,uuid) from public,anon,authenticated;
grant execute on function public.brand_save_campaign_plan(uuid,uuid,uuid,uuid,text,jsonb,jsonb,integer,uuid) to service_role;

alter function public.brand_campaign_package(uuid,uuid) rename to brand_campaign_media_package;
create function public.brand_campaign_package(p_workspace uuid,p_campaign uuid) returns jsonb
language sql stable set search_path='' as $$
  select public.brand_campaign_media_package(p_workspace,p_campaign)
    || case when c.planner is null then '{}'::jsonb else jsonb_build_object('planner',c.planner) end
  from public.brand_campaigns c where c.workspace_id=p_workspace and c.id=p_campaign;
$$;
revoke all on function public.brand_campaign_package(uuid,uuid) from public,anon,authenticated;
grant execute on function public.brand_campaign_package(uuid,uuid) to service_role;

create table public.brand_campaign_exports (
  id uuid primary key,
  workspace_id uuid not null, campaign_id uuid not null,
  revision_hash text not null check(revision_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  foreign key(workspace_id,campaign_id) references public.brand_campaigns(workspace_id,id) on delete cascade
);
create index brand_campaign_exports_recent on public.brand_campaign_exports(workspace_id,campaign_id,created_at desc);
alter table public.brand_campaign_exports enable row level security;
revoke all on public.brand_campaign_exports from public,anon,authenticated;
grant select on public.brand_campaign_exports to authenticated;
grant all on public.brand_campaign_exports to service_role;
create policy member_read on public.brand_campaign_exports for select to authenticated using(public.brand_is_member(workspace_id));
