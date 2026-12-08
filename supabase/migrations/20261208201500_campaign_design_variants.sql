-- Existing campaign editor callers keep their original slot and revision behavior.
alter table public.brand_campaign_designs
  add column variant smallint not null default 1 check (variant between 1 and 12),
  add column label text check (length(trim(label)) between 1 and 80),
  drop constraint brand_campaign_designs_pkey,
  add primary key (workspace_id,campaign_id,kind,variant);

create or replace function public.brand_keep_campaign_design() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.design is not null then
    insert into public.brand_campaign_designs(workspace_id,campaign_id,kind,design,approved,revision)
    values (new.workspace_id,new.id,case when jsonb_array_length(new.design->'cards')>1 then 'carousel' else 'image' end,
      new.design,new.approved,new.revision)
    on conflict (workspace_id,campaign_id,kind,variant) do update
      set design=excluded.design,approved=excluded.approved,revision=excluded.revision;
  end if;
  return new;
end $$;

-- Asset removals and review withdrawals invalidate every referencing variation.
-- Advance variant revisions so an editor cannot save over a newer asset decision.
create function public.brand_advance_variant_revision() returns trigger language plpgsql set search_path='' as $$
begin
  if new.variant>1 and new.revision=old.revision and (new.design is distinct from old.design or new.approved is distinct from old.approved) then
    new.revision := old.revision+1;
  end if;
  return new;
end $$;
revoke all on function public.brand_advance_variant_revision() from public,anon,authenticated;
create trigger brand_advance_variant_revision before update of design,approved on public.brand_campaign_designs
  for each row execute function public.brand_advance_variant_revision();

-- Primary designs and their variants share membership, asset locks and approval checks.
create function public.brand_validate_design(p_workspace uuid,p_user uuid,p_approved boolean,p_design jsonb)
returns void language plpgsql set search_path='' as $$
declare ref record; media public.brand_assets;
begin
  perform 1 from public.brand_members where workspace_id=p_workspace and user_id=p_user and role in ('owner','editor') for share;
  if not found then raise exception 'Editing access is required'; end if;
  if jsonb_typeof(p_design->'cards') is distinct from 'array'
    or coalesce(jsonb_typeof(p_design->'videoIds'),'array')<>'array' then raise exception 'Invalid design references'; end if;
  if jsonb_array_length(p_design->'cards') not between 1 and 10 or jsonb_array_length(p_design->'cards')=2
    or (p_approved and exists(select 1 from jsonb_array_elements(p_design->'cards') card where card->>'photo' is null))
    then raise exception 'Invalid design references'; end if;
  for ref in
    select r.ref_id,r.purpose from (
      select card->>'photo' as ref_id,'photo' as purpose from jsonb_array_elements(p_design->'cards') card
      union all select p_design->>'logo','logo'
      union all select id,'video' from jsonb_array_elements_text(coalesce(p_design->'videoIds','[]')) id
    ) r where r.ref_id is not null group by r.ref_id,r.purpose order by r.ref_id,r.purpose
  loop
    select * into media from public.brand_assets where id=ref.ref_id::uuid and workspace_id=p_workspace for share;
    if not found
      or (ref.purpose='photo' and media.kind not in ('product','image','design'))
      or (ref.purpose='logo' and media.kind<>'logo') or (ref.purpose='video' and media.kind<>'video')
      or ((p_approved or ref.purpose='video') and not media.approved)
      then raise exception 'Design asset unavailable'; end if;
  end loop;
end $$;
revoke all on function public.brand_validate_design(uuid,uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.brand_validate_design(uuid,uuid,boolean,jsonb) to service_role;

create or replace function public.brand_save_design(p_workspace uuid,p_campaign uuid,p_user uuid,p_revision integer,p_approved boolean,p_design jsonb)
returns integer language plpgsql set search_path='' as $$
declare
  saved_revision integer;
begin
  perform public.brand_validate_design(p_workspace,p_user,p_approved,p_design);
  update public.brand_campaigns set design=p_design,approved=p_approved,revision=revision+1,updated_at=now()
    where workspace_id=p_workspace and id=p_campaign and revision=p_revision returning revision into saved_revision;
  if not found then raise exception 'Stale campaign revision'; end if;
  return saved_revision;
end $$;

create function public.brand_save_design_variant(p_workspace uuid,p_campaign uuid,p_user uuid,p_variant integer,p_label text,
  p_revision integer,p_approved boolean,p_design jsonb) returns integer language plpgsql set search_path='' as $$
declare saved integer; format_kind text;
begin
  if p_variant not between 2 and 12 or p_label is null or length(trim(p_label)) not between 1 and 80 or p_revision<0 then
    raise exception 'Invalid campaign variant';
  end if;
  perform public.brand_validate_design(p_workspace,p_user,p_approved,p_design);
  perform 1 from public.brand_campaigns where workspace_id=p_workspace and id=p_campaign for key share;
  if not found then raise exception 'Stale campaign revision'; end if;
  format_kind := case when jsonb_array_length(p_design->'cards')=1 then 'image' else 'carousel' end;
  if p_revision=0 then
    insert into public.brand_campaign_designs(workspace_id,campaign_id,kind,variant,label,design,approved,revision)
      values(p_workspace,p_campaign,format_kind,p_variant,trim(p_label),p_design,p_approved,1)
      on conflict do nothing returning revision into saved;
  else
    update public.brand_campaign_designs set label=trim(p_label), design=p_design, approved=p_approved, revision=revision+1
      where workspace_id=p_workspace and campaign_id=p_campaign and kind=format_kind and variant=p_variant and revision=p_revision returning revision into saved;
  end if;
  if saved is null then
    select revision into saved from public.brand_campaign_designs where workspace_id=p_workspace and campaign_id=p_campaign
      and kind=format_kind and variant=p_variant and revision=p_revision+1 and design=p_design and label=trim(p_label) and approved=p_approved;
    if not found then raise exception 'Stale campaign revision'; end if;
  end if;
  return saved;
end $$;
revoke all on function public.brand_save_design_variant(uuid,uuid,uuid,integer,text,integer,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.brand_save_design_variant(uuid,uuid,uuid,integer,text,integer,boolean,jsonb) to service_role;

create or replace function public.brand_campaign_media_package(p_workspace uuid,p_campaign uuid) returns jsonb
language sql stable set search_path='' as $$
  with campaign as (
    select c.*,p.asset_id as original_id from public.brand_campaigns c
    join public.brand_products p on p.workspace_id=c.workspace_id and p.id=c.product_id
    where c.workspace_id=p_workspace and c.id=p_campaign
  ), versions as (
    select kind,variant,label,design,approved,revision from public.brand_campaign_designs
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
    'supportsVariants',true,
    'designs',coalesce((select jsonb_agg(to_jsonb(v) order by v.kind,v.variant) from versions v),'[]'::jsonb),
    'assets',coalesce((select jsonb_agg(to_jsonb(m) order by m.name,m.id) from media m),'[]'::jsonb)
  ) from campaign c;
$$;
