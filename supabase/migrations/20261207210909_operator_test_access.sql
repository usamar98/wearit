-- The service role can check a single capability without reading auth.users.
create schema if not exists wearbrief_private;
revoke all on schema wearbrief_private from public, anon, authenticated;
grant usage on schema wearbrief_private to service_role;

create or replace function wearbrief_private.has_test_access(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = p_user and u.email_confirmed_at is not null
      and u.deleted_at is null and u.is_anonymous is false
      and u.raw_app_meta_data @> '{"wearbrief_test_access": true}'::jsonb
  );
$$;
revoke all on function wearbrief_private.has_test_access(uuid) from public, anon, authenticated;
grant execute on function wearbrief_private.has_test_access(uuid) to service_role;

create or replace function public.wearbrief_has_test_access(p_user uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select wearbrief_private.has_test_access(p_user);
$$;
revoke all on function public.wearbrief_has_test_access(uuid) from public, anon, authenticated;
grant execute on function public.wearbrief_has_test_access(uuid) to service_role;
