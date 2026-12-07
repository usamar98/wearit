create table public.brand_account_closures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  status text not null check (status in ('consumer_deleting','review_requested','in_review','completed')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table public.brand_account_closures enable row level security;
revoke all on public.brand_account_closures from public,anon,authenticated;
grant select(id,user_id,status,requested_at) on public.brand_account_closures to authenticated;
grant all on public.brand_account_closures to service_role;
create policy own_account_closure on public.brand_account_closures for select to authenticated using (user_id=(select auth.uid()));
create index brand_account_closures_pending_idx on public.brand_account_closures(requested_at)
  where status in ('review_requested','in_review');

create function public.brand_plan_account_exit(p_user uuid) returns jsonb language plpgsql set search_path='' as $$
declare record_id uuid; existing_status text; next_status text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,571));
  select id,status into record_id,existing_status from public.brand_account_closures where user_id=p_user;
  if existing_status in ('review_requested','in_review') then
    return jsonb_build_object('strategy','review','id',record_id);
  end if;
  if exists(select 1 from public.brand_workspaces where owner_id=p_user)
    or exists(select 1 from public.brand_members where user_id=p_user)
    or exists(select 1 from public.brand_checkout_orders where owner_id=p_user)
    or exists(select 1 from public.brand_entitlements where owner_id=p_user)
    or exists(select 1 from public.brand_jobs where user_id=p_user) then
      next_status:='review_requested';
  else next_status:='consumer_deleting';
  end if;
  insert into public.brand_account_closures(user_id,status) values(p_user,next_status)
    on conflict(user_id) do update set status=excluded.status returning id into record_id;
  return jsonb_build_object('strategy',case when next_status='review_requested' then 'review' else 'consumer' end,'id',record_id);
end $$;

-- New restrictive business references and the deletion preflight use the same
-- lock even when a membership or an order is created on another connection.
create function public.brand_guard_account_reference() returns trigger language plpgsql security definer set search_path='' as $$
declare owner uuid;
begin
  owner:=(to_jsonb(new)->>tg_argv[0])::uuid;
  perform pg_advisory_xact_lock(hashtextextended(owner::text,571));
  if exists(select 1 from public.brand_account_closures where user_id=owner and status='consumer_deleting') then
    raise exception 'Account deletion is in progress';
  end if;
  return new;
end $$;
create trigger guard_workspace_account before insert or update of owner_id on public.brand_workspaces
  for each row execute function public.brand_guard_account_reference('owner_id');
create trigger guard_member_account before insert or update of user_id on public.brand_members
  for each row execute function public.brand_guard_account_reference('user_id');
create trigger guard_order_account before insert or update of owner_id on public.brand_checkout_orders
  for each row execute function public.brand_guard_account_reference('owner_id');
create trigger guard_grant_account before insert or update of owner_id on public.brand_entitlements
  for each row execute function public.brand_guard_account_reference('owner_id');
create trigger guard_job_account before insert or update of user_id on public.brand_jobs
  for each row execute function public.brand_guard_account_reference('user_id');

create function public.brand_finish_account_exit() returns trigger language plpgsql set search_path='' as $$
begin
  if old.user_id is not null and new.user_id is null then
    new.status:='completed'; new.completed_at:=now();
  end if;
  return new;
end $$;
create trigger finish_account_exit before update of user_id on public.brand_account_closures
  for each row execute function public.brand_finish_account_exit();
revoke all on function public.brand_plan_account_exit(uuid), public.brand_guard_account_reference(),public.brand_finish_account_exit() from public,anon,authenticated;
grant execute on function public.brand_plan_account_exit(uuid) to service_role;
