-- Only verified Bria cutouts publish PNG files. Preserve the existing locked import and settlement behavior.
create or replace function public.brand_publish_generation(p_job uuid,p_path text,p_name text,p_mime text,p_metadata jsonb)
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
  if attempt.storage_path is null or attempt.discard or p_mime is null or
    (case when j.operation='background-remove' then p_mime <> 'image/png' else p_mime not in ('image/jpeg','video/mp4') end) then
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
