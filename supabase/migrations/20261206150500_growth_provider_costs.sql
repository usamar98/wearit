-- Operator-imported totals for the WearIt share of actual provider invoices.
create table public.growth_provider_costs (
  month date not null check (extract(day from month) = 1),
  provider text not null check (provider ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  service text not null check (service in ('search', 'generation')),
  currency text not null check (currency = 'USD'),
  amount_cents integer not null check (amount_cents >= 0),
  primary key (month, provider, service)
);

alter table public.growth_provider_costs enable row level security;
revoke all on public.growth_provider_costs from public, anon, authenticated;
grant select, insert, update on public.growth_provider_costs to service_role;

create function public.wearit_provider_cost_summary()
returns table (
  provider text,
  service text,
  first_month date,
  last_month date,
  months_reported bigint,
  total_cents bigint
)
language sql stable security invoker set search_path = public, pg_temp as $$
  select c.provider, c.service, min(c.month), max(c.month), count(*), sum(c.amount_cents)
  from public.growth_provider_costs c
  group by c.provider, c.service
  order by c.provider, c.service
$$;

revoke all on function public.wearit_provider_cost_summary() from public, anon, authenticated;
grant execute on function public.wearit_provider_cost_summary() to service_role;
