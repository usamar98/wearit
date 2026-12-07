create table public.brand_assets (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
 kind text not null check(kind in ('product','logo','model','image','video','design')),
 name text not null check(length(name) between 1 and 160), storage_path text unique not null,
 mime text not null, approved boolean not null default false, metadata jsonb not null default '{}',
 created_at timestamptz not null default now(), unique(workspace_id,id),
 check(split_part(storage_path,'/',1)=workspace_id::text)
);
create table public.brand_products (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
 name text not null, sku text not null default '', category text not null default '', description text not null default '',
 price_cents integer check(price_cents>=0), currency text not null default 'USD', product_url text not null default '',
 colors text not null default '', materials text not null default '', details text not null default '', asset_id uuid,
 created_at timestamptz not null default now(), unique(workspace_id,id),
 foreign key(workspace_id,asset_id) references public.brand_assets(workspace_id,id)
);
create table public.brand_kits (
 workspace_id uuid primary key references public.brand_workspaces(id) on delete cascade, data jsonb not null default '{}', logo_id uuid,
 foreign key(workspace_id,logo_id) references public.brand_assets(workspace_id,id)
);
create table public.brand_campaigns (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
 product_id uuid not null, name text not null, brief jsonb not null, design jsonb, approved boolean not null default false,
 revision integer not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(workspace_id,product_id) references public.brand_products(workspace_id,id), unique(workspace_id,id)
);
create index brand_assets_workspace_time on public.brand_assets(workspace_id,created_at desc);
create index brand_products_workspace_time on public.brand_products(workspace_id,created_at desc);
create index brand_campaigns_workspace_time on public.brand_campaigns(workspace_id,updated_at desc);
create table public.brand_write_windows(workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,
 starts_at timestamptz not null default now(), n int not null default 1,primary key(workspace_id,user_id));
create function public.brand_allow_write(p_workspace uuid,p_user uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare total integer;
begin
 if not exists(select 1 from brand_members where workspace_id=p_workspace and user_id=p_user and role in ('owner','editor')) then return false; end if;
 insert into brand_write_windows as w(workspace_id,user_id) values(p_workspace,p_user)
 on conflict(workspace_id,user_id) do update set n=case when w.starts_at<=now()-interval '1 minute' then 1 else least(w.n+1,1000) end,
 starts_at=case when w.starts_at<=now()-interval '1 minute' then now() else w.starts_at end returning n into total;
 return total<=60;
end $$;
revoke all on function public.brand_allow_write(uuid,uuid) from public,anon,authenticated;
grant execute on function public.brand_allow_write(uuid,uuid) to service_role;
alter table public.brand_write_windows enable row level security;
revoke all on public.brand_write_windows from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['brand_assets','brand_products','brand_kits','brand_campaigns'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 execute format('create policy member_read on public.%I for select to authenticated using (public.brand_is_member(workspace_id))',t);
 end loop;
end $$;
insert into storage.buckets(id,name,public) values('brand-media','brand-media',false) on conflict(id) do nothing;
create table public.brand_media_removals (
 workspace_id uuid not null references public.brand_workspaces(id) on delete cascade, asset_id uuid not null,
 storage_path text not null, primary key(workspace_id,asset_id)
);
alter table public.brand_media_removals enable row level security;
revoke all on public.brand_media_removals from public,anon,authenticated;
grant all on public.brand_media_removals to service_role;
create function public.brand_detach_asset(p_workspace uuid,p_asset uuid,p_user uuid) returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare
 path text;
 affected record;
 next_design jsonb;
 cards jsonb;
 photo_ref jsonb:=jsonb_build_array(jsonb_build_object('photo',p_asset));
begin
 if not exists(select 1 from brand_members where workspace_id=p_workspace and user_id=p_user and role in ('owner','editor')) then raise exception 'access denied'; end if;
 select storage_path into path from brand_assets where workspace_id=p_workspace and id=p_asset for update;
 if path is null then
  return (select storage_path from brand_media_removals where workspace_id=p_workspace and asset_id=p_asset);
 end if;
 insert into brand_media_removals values(p_workspace,p_asset,path);
 update brand_products set asset_id=null where workspace_id=p_workspace and asset_id=p_asset;
 update brand_kits set logo_id=null,data=jsonb_set(data,'{logo_id}','null') where workspace_id=p_workspace and logo_id=p_asset;
 for affected in
  select id,design from brand_campaigns where workspace_id=p_workspace
    and (design->>'logo'=p_asset::text or (design->'videoIds') ? p_asset::text or (design->'cards') @> photo_ref)
    order by id for update
 loop
  next_design:=affected.design;
  if next_design->>'logo'=p_asset::text then
    next_design:=jsonb_set(next_design,'{logo}','null'::jsonb);
  end if;
  if (next_design->'videoIds') ? p_asset::text then
    next_design:=jsonb_set(next_design,'{videoIds}',(next_design->'videoIds')-p_asset::text);
  end if;
  if (next_design->'cards') @> photo_ref then
    select jsonb_agg(case when card->>'photo'=p_asset::text then jsonb_set(card,'{photo}','null'::jsonb)
                          else card end order by position)
      into cards from jsonb_array_elements(next_design->'cards') with ordinality as items(card,position);
    next_design:=jsonb_set(next_design,'{cards}',cards);
  end if;
  update brand_campaigns set design=next_design,approved=false,revision=revision+1,updated_at=now() where id=affected.id;
 end loop;
 delete from brand_assets where workspace_id=p_workspace and id=p_asset;
 return path;
end $$;
revoke all on function public.brand_detach_asset(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.brand_detach_asset(uuid,uuid,uuid) to service_role;

-- Lock assets in ID order before touching the campaign, matching brand_detach_asset's
-- asset-then-campaign ordering. A deleted reference cannot survive an approval.
create function public.brand_save_design(p_workspace uuid,p_campaign uuid,p_user uuid,p_revision integer,p_approved boolean,p_design jsonb)
returns integer language plpgsql set search_path='' as $$
declare
  ref record;
  media public.brand_assets;
  saved_revision integer;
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
  update public.brand_campaigns set design=p_design,approved=p_approved,revision=revision+1,updated_at=now()
    where workspace_id=p_workspace and id=p_campaign and revision=p_revision returning revision into saved_revision;
  if not found then raise exception 'Stale campaign revision'; end if;
  return saved_revision;
end $$;
revoke all on function public.brand_save_design(uuid,uuid,uuid,integer,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.brand_save_design(uuid,uuid,uuid,integer,boolean,jsonb) to service_role;
