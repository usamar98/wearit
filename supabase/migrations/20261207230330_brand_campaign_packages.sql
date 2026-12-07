-- Keep each editable format when a merchant moves between photography, ads and video.
create table public.brand_campaign_designs (
  workspace_id uuid not null,
  campaign_id uuid not null,
  kind text not null check (kind in ('image','carousel')),
  design jsonb not null,
  approved boolean not null,
  revision integer not null,
  primary key (workspace_id,campaign_id,kind),
  foreign key (workspace_id,campaign_id) references public.brand_campaigns(workspace_id,id) on delete cascade
);
alter table public.brand_campaign_designs enable row level security;
revoke all on public.brand_campaign_designs from public,anon,authenticated;
grant select,insert,update,delete on public.brand_campaign_designs to service_role;

create function public.brand_keep_campaign_design() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.design is not null then
    insert into public.brand_campaign_designs(workspace_id,campaign_id,kind,design,approved,revision)
    values (new.workspace_id,new.id,case when jsonb_array_length(new.design->'cards')>1 then 'carousel' else 'image' end,
      new.design,new.approved,new.revision)
    on conflict (workspace_id,campaign_id,kind) do update
      set design=excluded.design,approved=excluded.approved,revision=excluded.revision;
  end if;
  return new;
end $$;
revoke all on function public.brand_keep_campaign_design() from public,anon,authenticated;
create trigger brand_keep_campaign_design after insert or update of design,approved,revision
  on public.brand_campaigns for each row execute function public.brand_keep_campaign_design();
insert into public.brand_campaign_designs(workspace_id,campaign_id,kind,design,approved,revision)
select workspace_id,id,case when jsonb_array_length(design->'cards')>1 then 'carousel' else 'image' end,
  design,approved,revision from public.brand_campaigns where design is not null;

-- The existing review and deletion routines update the current design. Cover the other saved format too.
create function public.brand_invalidate_saved_designs() returns trigger
language plpgsql set search_path='' as $$
begin
  update public.brand_campaign_designs
  set approved=false, design=case when tg_op='DELETE' then
    design || jsonb_build_object(
      'logo',case when design->>'logo'=old.id::text then 'null'::jsonb else design->'logo' end,
      'videoIds',coalesce(design->'videoIds','[]'::jsonb)-old.id::text,
      'cards',(select jsonb_agg(case when card->>'photo'=old.id::text then card || '{"photo":null}'::jsonb else card end
        order by pos) from jsonb_array_elements(design->'cards') with ordinality as cards(card,pos))
    ) else design end
  where workspace_id=old.workspace_id and (
    design->>'logo'=old.id::text or (design->'videoIds') ? old.id::text
    or (design->'cards') @> jsonb_build_array(jsonb_build_object('photo',old.id))
  );
  return old;
end $$;
revoke all on function public.brand_invalidate_saved_designs() from public,anon,authenticated;
create trigger brand_asset_unapproved after update of approved on public.brand_assets
  for each row when (old.approved and not new.approved) execute function public.brand_invalidate_saved_designs();
create trigger brand_asset_removed after delete on public.brand_assets
  for each row execute function public.brand_invalidate_saved_designs();

-- Resolve the campaign, both revisions, and all scoped media in one consistent database snapshot.
create function public.brand_campaign_package(p_workspace uuid,p_campaign uuid) returns jsonb
language sql stable set search_path='' as $$
  with campaign as (
    select c.*,p.asset_id as original_id from public.brand_campaigns c
    join public.brand_products p on p.workspace_id=c.workspace_id and p.id=c.product_id
    where c.workspace_id=p_workspace and c.id=p_campaign
  ), versions as (
    select kind,design,approved,revision from public.brand_campaign_designs
    where workspace_id=p_workspace and campaign_id=p_campaign
  ), design_refs as (
    select cards->>'photo' as ref from versions, jsonb_array_elements(design->'cards') cards where approved
    union select design->>'logo' from versions where approved
    union select video from versions, jsonb_array_elements_text(design->'videoIds') video where approved
  ), video_sources as (
    select a.metadata->>'sourceId' as ref from public.brand_assets a cross join campaign c
    where a.workspace_id=c.workspace_id and a.kind='video' and a.approved and (
      (a.metadata->>'campaignId'=c.id::text and a.metadata->>'productId'=c.product_id::text)
      or a.id::text in (select ref from design_refs)
    )
  ), media as (
    select a.id,a.name,a.kind,a.mime,a.approved,
      jsonb_strip_nulls(jsonb_build_object('productId',a.metadata->'productId','campaignId',a.metadata->'campaignId')) as metadata
    from public.brand_assets a cross join campaign c
    where a.workspace_id=c.workspace_id and (
      a.id=c.original_id
      or (a.kind in ('image','design') and a.metadata->>'productId'=c.product_id::text and (
        (a.id::text=c.brief->>'sourceAssetId' and coalesce(a.metadata->>'campaignId',c.id::text)=c.id::text)
        or a.id::text in (select ref from video_sources)
      ))
      or (a.kind in ('image','video') and a.metadata->>'campaignId'=c.id::text and a.metadata->>'productId'=c.product_id::text)
      or a.id::text in (select ref from design_refs)
    )
  )
  select jsonb_build_object(
    'id',c.id,'name',c.name,'brief',c.brief,
    'designs',coalesce((select jsonb_agg(to_jsonb(v) order by v.kind) from versions v),'[]'::jsonb),
    'assets',coalesce((select jsonb_agg(to_jsonb(m) order by m.name,m.id) from media m),'[]'::jsonb)
  ) from campaign c;
$$;
revoke all on function public.brand_campaign_package(uuid,uuid) from public,anon,authenticated;
grant execute on function public.brand_campaign_package(uuid,uuid) to service_role;
