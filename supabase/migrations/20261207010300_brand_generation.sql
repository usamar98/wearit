create table public.brand_photo_batches (
  id uuid primary key,
  workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  product_ids uuid[] not null check (cardinality(product_ids) between 2 and 3),
  created_at timestamptz not null default now()
);
create index brand_photo_batches_workspace on public.brand_photo_batches(workspace_id,created_at desc);
create index brand_jobs_pending_fal on public.brand_jobs(updated_at)
  where provider='fal' and kind='generation' and state in ('queued','processing');
alter table public.brand_photo_batches enable row level security;
revoke all on public.brand_photo_batches from public,anon,authenticated;
grant select,insert on public.brand_photo_batches to service_role;

-- Each worker owns a unique storage key. This outbox survives lost storage or
-- HTTP acknowledgements and lets cron remove abandoned uploads.
create table public.brand_generation_imports (
  storage_path text primary key,
  workspace_id uuid not null references public.brand_workspaces(id) on delete cascade,
  job_id uuid not null references public.brand_jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  discard boolean not null default false,
  check (split_part(storage_path,'/',1)=workspace_id::text and split_part(storage_path,'/',2)='generated')
);
create index brand_generation_imports_cleanup on public.brand_generation_imports(created_at);
alter table public.brand_generation_imports enable row level security;
revoke all on public.brand_generation_imports from public,anon,authenticated;
grant select,insert,update,delete on public.brand_generation_imports to service_role;

create function public.brand_publish_generation(p_job uuid,p_path text,p_name text,p_mime text,p_metadata jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  j public.brand_jobs;
  attempt public.brand_generation_imports;
  stored_path text;
begin
  -- Follow the shared ledger's lock order when publishing and settling together.
  perform pg_advisory_xact_lock(77190111);
  select * into strict j from public.brand_jobs where id=p_job for update;
  if j.provider<>'fal' or j.kind<>'generation' or j.provider_request_id is null then
    raise exception 'Generation is not publishable';
  end if;
  select * into attempt from public.brand_generation_imports
    where storage_path=p_path and job_id=p_job and workspace_id=j.workspace_id for update;
  select storage_path into stored_path from public.brand_assets where workspace_id=j.workspace_id and id=p_job;
  if j.state in ('failed','completed') then
    -- A delayed worker must never recreate an output, including after deletion.
    if stored_path is distinct from p_path then
      update public.brand_generation_imports set discard=true where storage_path=p_path and job_id=p_job;
    end if;
    return to_jsonb(j);
  end if;
  if attempt.storage_path is null or attempt.discard or p_mime not in ('image/jpeg','video/mp4') then
    raise exception 'Unregistered generation output';
  end if;
  if stored_path is null then
    insert into public.brand_assets(id,workspace_id,kind,name,storage_path,mime,approved,metadata)
      values(p_job,j.workspace_id,case when p_mime='video/mp4' then 'video' else 'image' end,p_name,p_path,p_mime,false,p_metadata);
    stored_path:=p_path;
  end if;
  perform public.brand_settle_job(p_job,'completed',jsonb_build_object('assetId',p_job,'costBasis','reserved estimate'),null);
  if stored_path=p_path then
    delete from public.brand_generation_imports where storage_path=p_path;
  else
    update public.brand_generation_imports set discard=true where storage_path=p_path;
  end if;
  select * into strict j from public.brand_jobs where id=p_job;
  return to_jsonb(j);
end $$;
revoke all on function public.brand_publish_generation(uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.brand_publish_generation(uuid,text,text,text,jsonb) to service_role;

create function public.brand_generation_asset_deleted() returns trigger language plpgsql set search_path='' as $$
begin
  update public.brand_jobs set result=(result-'assetId') || jsonb_build_object('assetDeleted',true,'message','Output deleted from the asset library.')
    where id=old.id and workspace_id=old.workspace_id and provider='fal' and kind='generation' and state='completed';
  return old;
end $$;
create trigger brand_generation_asset_deleted after delete on public.brand_assets
  for each row when (old.kind in ('image','video')) execute function public.brand_generation_asset_deleted();
revoke all on function public.brand_generation_asset_deleted() from public,anon,authenticated;
