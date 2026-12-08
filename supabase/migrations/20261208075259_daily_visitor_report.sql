create index growth_sessions_started_visitor on public.growth_sessions(started_at, visitor_id);

create function public.wearbrief_daily_visitors()
returns table (day date, visitors bigint)
language sql stable security invoker set search_path = '' as $$
  with period as (
    select (now() at time zone 'UTC')::date - 6 as first_day
  ), measured as (
    select (s.started_at at time zone 'UTC')::date as session_day,
           count(distinct s.visitor_id) as visitors
    from public.growth_sessions s cross join period
    where s.started_at >= (period.first_day::timestamp at time zone 'UTC')
      and s.started_at <= now()
    group by 1
  )
  select first_day + n, coalesce(measured.visitors, 0)
  from period cross join generate_series(0, 6) as days(n)
  left join measured on measured.session_day = first_day + n
  order by n desc
$$;

revoke all on function public.wearbrief_daily_visitors() from public, anon, authenticated;
grant execute on function public.wearbrief_daily_visitors() to service_role;
