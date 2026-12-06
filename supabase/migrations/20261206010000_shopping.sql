create table public.search_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  request_key uuid not null,
  mode text not null check (mode in ('text','image','compare')),
  provider text not null check (provider in ('dataforseo','serpapi')),
  market text not null,
  label text not null,
  status text not null default 'starting' check (status in ('starting','pending','done','failed','review')),
  exact_match boolean not null default false,
  base_offer_id uuid,
  task_id text,
  cache_key text,
  reservation_id uuid,
  settled_at timestamptz,
  image_path text,
  last_poll timestamptz,
  failure text,
  created_at timestamptz not null default now(),
  unique (user_id,request_key)
);
create index search_history_recent on public.search_history(user_id,created_at desc);
create unique index search_history_active_query on public.search_history(user_id,cache_key)
where cache_key is not null and status in ('starting','pending');
create table public.product_offers (
  id uuid primary key default gen_random_uuid(),
  search_id uuid not null references public.search_history on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  position int not null, payload jsonb not null,
  created_at timestamptz not null default now(),
  unique(search_id,position)
);
create index product_offers_owner on public.product_offers(user_id);
alter table public.search_history add foreign key(base_offer_id) references public.product_offers on delete set null;
create table public.search_cache (
  cache_key text primary key,
  offers jsonb not null,
  expires_at timestamptz not null
);
create index search_cache_expiry on public.search_cache(expires_at);
create table public.stylist_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  request_key uuid not null, plan jsonb not null, created_at timestamptz not null default now(),
  unique(user_id,request_key)
);
alter table public.search_history enable row level security;
alter table public.product_offers enable row level security;
alter table public.search_cache enable row level security;
alter table public.stylist_sessions enable row level security;
revoke all on public.search_history,public.product_offers,public.search_cache,public.stylist_sessions from public,anon,authenticated;
grant select on public.search_history,public.product_offers,public.stylist_sessions to authenticated;
grant all on public.search_history,public.product_offers,public.search_cache,public.stylist_sessions to service_role;
create policy own_searches on public.search_history for select to authenticated using (user_id=(select auth.uid()));
create policy own_offers on public.product_offers for select to authenticated using (user_id=(select auth.uid()));
create policy own_styling on public.stylist_sessions for select to authenticated using (user_id=(select auth.uid()));
