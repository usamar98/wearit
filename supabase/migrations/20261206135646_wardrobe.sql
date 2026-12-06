create table public.uploaded_images (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  purpose text not null check (purpose in ('portrait','garment')), object_path text not null unique,
  consent_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table public.tryon_jobs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  portrait_id uuid references public.uploaded_images on delete set null,
  garment_id uuid references public.uploaded_images on delete set null, offer_id uuid,
  category text not null check (category in ('auto','tops','bottoms','one-pieces')),
  status text not null default 'created' check(status in ('created','submitting','processing','completed','failed','review')),
  reservation_id uuid, prediction_id text unique, failure text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.tryon_results (
  id uuid primary key references public.tryon_jobs on delete cascade, user_id uuid not null references auth.users on delete cascade,
  object_path text not null unique, created_at timestamptz not null default now()
);
create table public.saved_products (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  offer_id uuid not null, payload jsonb not null, created_at timestamptz not null default now(), unique(user_id,offer_id)
);
create table public.outfit_collections (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  name text not null check(length(name) between 1 and 80), created_at timestamptz not null default now()
);
create table public.outfit_items (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  collection_id uuid not null references public.outfit_collections on delete cascade,
  result_id uuid references public.tryon_results on delete cascade, product_id uuid references public.saved_products on delete cascade,
  check(num_nonnulls(result_id,product_id)=1), unique(collection_id,result_id), unique(collection_id,product_id)
);
create table public.share_links (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  token_hash text not null unique, snapshot jsonb not null, kind text not null check(kind in ('look','poll')),
  revoked boolean not null default false, created_at timestamptz not null default now()
);
create table public.outfit_polls (
  id uuid primary key references public.share_links on delete cascade
);
create table public.poll_options (
  id uuid primary key default gen_random_uuid(), poll_id uuid not null references public.outfit_polls on delete cascade,
  position integer not null check(position between 0 and 3), unique(poll_id,position), unique(id,poll_id)
);
create table public.poll_votes (
  id uuid primary key default gen_random_uuid(), poll_id uuid not null references public.outfit_polls on delete cascade,
  option_id uuid not null, voter_hash text not null, network_hash text not null, created_at timestamptz not null default now(),
  foreign key(option_id,poll_id) references public.poll_options(id,poll_id) on delete cascade, unique(poll_id,voter_hash)
);
create index wardrobe_active_jobs on public.tryon_jobs(status,updated_at) where status in ('created','processing','submitting');
create index wardrobe_network_votes on public.poll_votes(network_hash,created_at);
do $$ declare t text; begin
  foreach t in array array['uploaded_images','tryon_jobs','tryon_results','saved_products','outfit_collections','outfit_items','share_links','outfit_polls','poll_options','poll_votes'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated, public',t);
    execute format('grant all on public.%I to service_role',t);
    if t not in ('outfit_polls','poll_options','poll_votes') then
      execute format('create index %I on public.%I(user_id)',t||'_owner',t);
    end if;
  end loop;
end $$;

create function public.wardrobe_quota_guard() returns trigger language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || tg_table_name,0));
  if tg_table_name='tryon_jobs' then
    if exists(select 1 from public.tryon_jobs where id=new.id) then return new; end if;
    if (select count(*) from public.tryon_jobs where user_id=new.user_id and status in ('created','submitting','processing') and created_at> now()-interval '1 hour')>=2 then
      raise exception 'active_job_limit'; end if;
  elsif tg_table_name='uploaded_images' then
    if (select count(*) from public.uploaded_images where user_id=new.user_id)>=100 then raise exception 'upload_limit'; end if;
  end if;
  return new;
end $$;
create trigger wardrobe_job_limit before insert on public.tryon_jobs for each row execute function public.wardrobe_quota_guard();
create trigger wardrobe_upload_limit before insert on public.uploaded_images for each row execute function public.wardrobe_quota_guard();

create function public.wardrobe_create_collection(owner_id uuid, title text, allowed integer) returns uuid language plpgsql set search_path='' as $$
declare new_id uuid; begin
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || 'collections',0));
  if (select count(*) from public.outfit_collections where user_id=owner_id)>=allowed then raise exception 'collection_limit'; end if;
  insert into public.outfit_collections(user_id,name) values(owner_id,title) returning id into new_id;
  return new_id;
end $$;
create function public.wardrobe_publish(owner_id uuid, digest text, looks jsonb, share_kind text) returns uuid language plpgsql set search_path='' as $$
declare key uuid; begin
  if share_kind='poll' and jsonb_array_length(looks) not between 2 and 4 then raise exception 'invalid_poll'; end if;
  insert into public.share_links(user_id,token_hash,snapshot,kind) values(owner_id,digest,looks,share_kind) returning id into key;
  if share_kind='poll' then
    insert into public.outfit_polls values(key);
    insert into public.poll_options(poll_id,position) select key,pos from generate_series(0,jsonb_array_length(looks)-1) as pos;
  end if;
  return key;
end $$;
create function public.wardrobe_vote(link_hash text, choice uuid, voter text, network text) returns boolean language plpgsql set search_path='' as $$
declare poll uuid; begin
  select id into poll from public.share_links where token_hash=link_hash and kind='poll' and revoked=false for share;
  if poll is null or not exists(select 1 from public.poll_options where poll_id=poll and id=choice) then raise exception 'invalid_option'; end if;
  perform pg_advisory_xact_lock(hashtextextended(network,0));
  if (select count(*) from public.poll_votes where network_hash=network and created_at>now()-interval '1 hour')>=12 then raise exception 'vote_limit'; end if;
  insert into public.poll_votes(poll_id,option_id,voter_hash,network_hash) values(poll,choice,voter,network) on conflict(poll_id,voter_hash) do nothing;
  return found;
end $$;
revoke execute on function public.wardrobe_quota_guard(), public.wardrobe_create_collection(uuid,text,integer), public.wardrobe_publish(uuid,text,jsonb,text), public.wardrobe_vote(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.wardrobe_create_collection(uuid,text,integer), public.wardrobe_publish(uuid,text,jsonb,text), public.wardrobe_vote(text,uuid,text,text) to service_role;

-- Couple terminal state to the platform's idempotent credit ledger. The row lock serializes
-- callback, browser, and cron observations. Referenced platform objects resolve at execution.
create function public.wardrobe_finish_job(owner_id uuid, job_id uuid, outcome text, reason text)
returns void language plpgsql set search_path='' as $$
declare job public.tryon_jobs; receipt uuid; delivered boolean;
begin
  if outcome not in ('completed','failed','abandoned') then raise exception 'invalid_outcome'; end if;
  select * into job from public.tryon_jobs where id=job_id and user_id=owner_id for update;
  if not found or job.status in ('completed','failed') then return; end if;
  receipt := job.reservation_id;
  if outcome='abandoned' then
    if job.status<>'created' or job.updated_at>now()-interval '10 minutes' then return; end if;
    select id into receipt from public.credit_transactions where user_id=owner_id and request_key='tryon:'||job_id;
  end if;
  select exists(select 1 from public.tryon_results where id=job_id and user_id=owner_id) into delivered;
  if outcome='completed' and not delivered then raise exception 'missing_result'; end if;
  if delivered and receipt is null then raise exception 'missing_reservation'; end if;
  if receipt is not null then
    perform public.wearit_settle(owner_id,receipt,case when delivered then 'committed' else 'released' end);
  end if;
  update public.tryon_jobs set status=case when delivered then 'completed' else 'failed' end,
    failure=case when delivered then null else reason end,reservation_id=receipt,updated_at=now() where id=job_id;
end $$;
revoke execute on function public.wardrobe_finish_job(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.wardrobe_finish_job(uuid,uuid,text,text) to service_role;
