-- Additive consumer records. All access is through authenticated server handlers.
create table public.outfit_saves (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null,
  draft jsonb not null check (octet_length(draft::text)<100000),
  updated_at timestamptz not null default now(),
  primary key(user_id,id)
);
create index outfit_saves_recent on public.outfit_saves(user_id,updated_at desc);
create table public.outfit_passes (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  customer text not null,
  session_id text unique,
  payment_id text unique,
  looks jsonb not null check (jsonb_array_length(looks)=3),
  status text not null default 'pending' check (status in ('pending','paid','refunded')),
  live boolean not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index outfit_pass_owner on public.outfit_passes(user_id,created_at desc);
create table public.outfit_previews (
  id uuid primary key,
  pass_id uuid not null references public.outfit_passes on delete cascade,
  request_id text unique,
  garment text not null,
  state text not null default 'reserved' check (state in ('reserved','waiting','failed','ready','deleted')),
  started_at timestamptz not null default now()
);
create index outfit_previews_pass on public.outfit_previews(pass_id,state);
create table public.outfit_meter (
  day date not null default current_date, bucket text not null,
  calls integer not null, reserved_usd numeric(12,6) not null default 0,
  primary key (day,bucket)
);
create table public.outfit_events (
  day date not null default current_date, visitor uuid not null,
  action text not null, hits integer not null default 1, primary key(day,visitor,action)
);
alter table public.outfit_saves enable row level security;
alter table public.outfit_passes enable row level security;
alter table public.outfit_previews enable row level security;
alter table public.outfit_meter enable row level security;
alter table public.outfit_events enable row level security;
revoke all on public.outfit_saves,public.outfit_passes,public.outfit_previews,public.outfit_meter,public.outfit_events from public,anon,authenticated;
grant select,insert,update,delete on public.outfit_saves,public.outfit_passes,public.outfit_previews,public.outfit_meter,public.outfit_events to service_role;

-- Charge a conservative upper bound *before* dispatch, including ambiguous submissions.
create function public.outfit_reserve(p_bucket text,p_cost numeric,p_limit numeric,p_calls int)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_cost<=0 or p_limit<p_cost or p_calls<1 then return false; end if;
  insert into public.outfit_meter as m(bucket,calls,reserved_usd) values ('total',1,p_cost)
    on conflict(day,bucket) do update set calls=m.calls+1,reserved_usd=m.reserved_usd+p_cost
    where m.reserved_usd+p_cost<=p_limit;
  if not found then return false; end if;
  insert into public.outfit_meter as m(bucket,calls,reserved_usd) values(p_bucket,1,p_cost)
    on conflict(day,bucket) do update set calls=m.calls+1,reserved_usd=m.reserved_usd+p_cost
    where m.calls<p_calls;
  if not found then raise exception 'Daily allowance exhausted'; end if;
  return true;
end $$;

create function public.outfit_preview_claim(p_user uuid,p_pass uuid,p_id uuid,p_garment text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.outfit_passes where id=p_pass and user_id=p_user and status='paid' for update;
  if not found then return false; end if;
  update public.outfit_previews set state='failed',request_id=null where pass_id=p_pass and
    ((state='reserved' and started_at<now()-interval '5 minutes') or (state='waiting' and started_at<now()-interval '1 hour'));
  if (select count(*) from public.outfit_previews where pass_id=p_pass and state<>'failed')>=2 then return false; end if;
  insert into public.outfit_previews(id,pass_id,garment) values (p_id,p_pass,p_garment) on conflict(id) do nothing;
  return found;
end $$;

create function public.outfit_track(p_visitor uuid,p_action text) returns void language sql security invoker set search_path='' as $$
  insert into public.outfit_events as e(visitor,action) values(p_visitor,p_action)
    on conflict(day,visitor,action) do update set hits=e.hits+1;
$$;
revoke execute on function public.outfit_reserve(text,numeric,numeric,int),public.outfit_preview_claim(uuid,uuid,uuid,text),public.outfit_track(uuid,text) from public,anon,authenticated;
grant execute on function public.outfit_reserve(text,numeric,numeric,int),public.outfit_preview_claim(uuid,uuid,uuid,text),public.outfit_track(uuid,text) to service_role;
