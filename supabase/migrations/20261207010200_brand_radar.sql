create table public.brand_ad_references (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
  platform text not null check (platform in ('meta','tiktok')),
  external_id text not null check (external_id ~ '^[0-9]{1,32}$'),
  ad jsonb not null,
  saved boolean not null default false,
  collection text not null default '',
  notes text not null default '',
  analysis jsonb,
  created_at timestamptz not null default now(),
  retrieved_at timestamptz not null,
  unique(workspace_id, platform, external_id),
  unique(workspace_id, id)
);
create index brand_ad_boards on public.brand_ad_references(workspace_id, saved, id);
create table public.brand_radar_pages (
  id uuid primary key,
  workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
  filter_hash text not null,
  request_hash text not null,
  page jsonb not null,
  retrieved_at timestamptz not null
);
create index brand_radar_page_age on public.brand_radar_pages(workspace_id, retrieved_at);
create index brand_radar_lookup on public.brand_radar_pages(workspace_id,request_hash,retrieved_at desc);
create table public.brand_ad_observations (
  page_id uuid not null,
  workspace_id uuid not null,
  ref_id uuid not null,
  retrieved_at timestamptz not null,
  active boolean,
  format text,
  primary key(page_id, ref_id),
  foreign key(workspace_id, ref_id) references public.brand_ad_references(workspace_id, id) on delete cascade
);
create index brand_ad_observation_history on public.brand_ad_observations(workspace_id, ref_id, retrieved_at desc);
create table public.brand_competitors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
  name text not null, advertiser_id text not null, country text not null, category text not null,
  website text, platform text not null default 'meta' check (platform = 'meta'),
  unique(workspace_id, platform, advertiser_id, country),
  unique(workspace_id,id)
);
create table public.brand_competitor_snapshots (
  id uuid primary key, workspace_id uuid not null, competitor_id uuid not null,
  retrieved_at timestamptz not null, ads jsonb not null, baseline boolean not null,
  new_ids text[] not null, returning_ids text[] not null, offers text[] not null, new_offers text[] not null,
  foreign key(workspace_id,competitor_id) references public.brand_competitors(workspace_id,id) on delete cascade
);
create index brand_competitor_timeline on public.brand_competitor_snapshots(workspace_id, competitor_id, retrieved_at desc);
alter table public.brand_ad_references enable row level security;
alter table public.brand_ad_observations enable row level security;
alter table public.brand_radar_pages enable row level security;
alter table public.brand_competitors enable row level security;
alter table public.brand_competitor_snapshots enable row level security;
revoke all on public.brand_ad_references, public.brand_ad_observations, public.brand_radar_pages,
  public.brand_competitors, public.brand_competitor_snapshots from public, anon, authenticated;
grant select on public.brand_ad_references, public.brand_ad_observations, public.brand_competitors,
  public.brand_competitor_snapshots to authenticated;
grant all on public.brand_ad_references, public.brand_ad_observations, public.brand_radar_pages,
  public.brand_competitors, public.brand_competitor_snapshots to service_role;
create policy brand_refs_members on public.brand_ad_references for select to authenticated using(public.brand_is_member(workspace_id));
create policy brand_observations_members on public.brand_ad_observations for select to authenticated using(public.brand_is_member(workspace_id));
create policy brand_watch_members on public.brand_competitors for select to authenticated using(public.brand_is_member(workspace_id));
create policy brand_snapshot_members on public.brand_competitor_snapshots for select to authenticated using(public.brand_is_member(workspace_id));

-- Commit normalized observations and the page cursor in one transaction, preserving merchant notes.
create function public.brand_record_radar_page(
  p_workspace uuid, p_id uuid, p_hash text, p_request text, p_page jsonb, p_watch uuid default null
) returns void language plpgsql set search_path = '' as $$
declare
  ts timestamptz := (p_page->>'retrieved')::timestamptz;
  ad jsonb; ref uuid; existed boolean;
  seen text[]; ids text[]; past_offers text[]; offers text[];
begin
  if p_watch is not null then
    perform id from public.brand_competitors where id=p_watch and workspace_id=p_workspace for update;
    if not found then raise exception 'Unknown competitor'; end if;
  end if;
  insert into public.brand_radar_pages(id,workspace_id,filter_hash,request_hash,page,retrieved_at)
    values(p_id,p_workspace,p_hash,p_request,p_page,ts) on conflict(id) do nothing;
  if not found then return; end if;
  for ad in select value from jsonb_array_elements(p_page->'ads') order by value->>'id' loop
    insert into public.brand_ad_references(workspace_id,platform,external_id,ad,retrieved_at)
      values(p_workspace,ad->>'platform',ad->>'id',ad,ts)
      on conflict(workspace_id,platform,external_id) do update set
        ad=case when excluded.retrieved_at >= brand_ad_references.retrieved_at then excluded.ad else brand_ad_references.ad end,
        retrieved_at=greatest(brand_ad_references.retrieved_at,excluded.retrieved_at)
      returning id into ref;
    insert into public.brand_ad_observations(page_id,workspace_id,ref_id,retrieved_at,active,format)
      values(p_id,p_workspace,ref,ts,(ad->>'active')::boolean,ad->>'format') on conflict do nothing;
  end loop;
  if p_watch is not null then
    select exists(select 1 from public.brand_competitor_snapshots where workspace_id=p_workspace and competitor_id=p_watch) into existed;
    select array(select distinct elem->>'id' from public.brand_competitor_snapshots s, jsonb_array_elements(s.ads) elem
      where s.workspace_id=p_workspace and s.competitor_id=p_watch) into seen;
    select array(select distinct offer from public.brand_competitor_snapshots s, unnest(s.offers) offer
      where s.workspace_id=p_workspace and s.competitor_id=p_watch) into past_offers;
    select array(select a->>'id' from jsonb_array_elements(p_page->'ads') a),
      array(select distinct a->>'offer' from jsonb_array_elements(p_page->'ads') a where a->>'offer' is not null)
      into ids,offers;
    insert into public.brand_competitor_snapshots values(p_id,p_workspace,p_watch,ts,p_page->'ads',not existed,
      array(select x from unnest(ids) x where existed and not x=any(seen)),
      array(select x from unnest(ids) x where x=any(seen)),offers,
      array(select x from unnest(offers) x where existed and not x=any(past_offers)));
  end if;
  delete from public.brand_radar_pages where workspace_id=p_workspace and retrieved_at < now()-interval '2 days';
end $$;
revoke all on function public.brand_record_radar_page(uuid,uuid,text,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.brand_record_radar_page(uuid,uuid,text,text,jsonb,uuid) to service_role;
