create table public.outfit_price_watches (
  collection_id uuid primary key references public.outfit_collections on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  target_cents integer not null check (target_cents > 0),
  currency text not null,
  below_target boolean not null default false
);
create index outfit_price_watches_owner on public.outfit_price_watches(user_id);
create table public.outfit_watch_listings (
  collection_id uuid not null references public.outfit_price_watches on delete cascade,
  product_id uuid not null references public.saved_products on delete cascade,
  listing_key text not null,
  price_cents bigint not null check(price_cents >= 0),
  checked_at timestamptz not null,
  primary key(collection_id,product_id)
);
create table public.outfit_price_alerts (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.outfit_price_watches on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  target_cents integer not null,
  total_cents bigint not null,
  currency text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index outfit_price_alerts_inbox on public.outfit_price_alerts(user_id,created_at desc) where read_at is null;
alter table public.outfit_price_watches enable row level security;
alter table public.outfit_watch_listings enable row level security;
alter table public.outfit_price_alerts enable row level security;
revoke all on public.outfit_price_watches, public.outfit_watch_listings, public.outfit_price_alerts from public,anon,authenticated;
grant all on public.outfit_price_watches, public.outfit_watch_listings, public.outfit_price_alerts to service_role;

-- Keep the entire retailer URL (including variant parameters) and all supplied
-- variant attributes. A different title, seller, condition or market is a new listing.
create function wearit_internal.quote_time(stamp text) returns timestamptz
language plpgsql immutable strict set search_path='' as $$
begin
  if stamp !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$' then return null; end if;
  return stamp::timestamptz;
exception when data_exception then return null;
end $$;
create function wearit_internal.watch_listing_key(p jsonb) returns text
language sql immutable set search_path='' as $$
  select case when p->>'url' ~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?/[^?#[:space:]]'
    and p->>'url' !~* '^https://([a-z0-9-]+\.)*(google\.[a-z.]+|googleadservices\.com|googleusercontent\.com|gstatic\.com)([:/]|$)'
    and p->>'url' !~* '^https://[^/]+/(search|s)([/?#]|$)'
    and nullif(trim(p->>'merchant'),'') is not null and nullif(trim(p->>'title'),'') is not null
    and p->>'currency' = case p->>'market' when 'US' then 'USD' when 'GB' then 'GBP' when 'AU' then 'AUD' when 'CA' then 'CAD' end
    and jsonb_typeof(p->'priceCents')='number' and p->>'priceCents' ~ '^[0-9]{1,12}$'
    and wearit_internal.quote_time(p->>'checkedAt') is not null
  then encode(sha256(convert_to(jsonb_build_array(p->>'url',lower(trim(p->>'merchant')),
    lower(trim(p->>'title')),p->>'market',p->>'currency',p->>'condition',p->'variant')::text,'UTF8')),'hex') end
$$;

create function public.wearit_watch_products(p_user uuid,p_collection uuid)
returns table(product_id uuid,payload jsonb,listing_key text,refresh_offer_id uuid)
language sql stable security definer set search_path='' as $$
  select i.product_id,coalesce(o.payload,s.payload),wearit_internal.watch_listing_key(o.payload),base.id
  from public.outfit_items i
  join public.outfit_collections c on c.id=i.collection_id and c.user_id=p_user
  join public.saved_products s on s.id=i.product_id and s.user_id=p_user
  left join public.product_offers o on o.id=s.offer_id and o.user_id=p_user
  left join public.search_history h on h.id=o.search_id and h.user_id=p_user and h.mode='compare'
  left join public.product_offers base on base.id=h.base_offer_id and base.user_id=p_user and jsonb_typeof(base.payload->'compare')='object'
  where i.collection_id=p_collection and i.user_id=p_user order by i.id
$$;

-- Call with the watch row locked. Each alert marks one threshold crossing,
-- and requires a quote from the last 24 hours for every shopping item.
create function wearit_internal.evaluate_watch(p_collection uuid) returns void
language plpgsql set search_path='' as $$
declare w public.outfit_price_watches; amount bigint; oldest timestamptz; newest timestamptz;
begin
  select * into w from public.outfit_price_watches where collection_id=p_collection for update;
  if not found then return; end if;
  select sum(price_cents),min(checked_at),max(checked_at) into amount,oldest,newest from public.outfit_watch_listings where collection_id=p_collection;
  if amount is null or oldest < now()-interval '24 hours' or newest > now()+interval '1 minute' then return; end if;
  if (amount <= w.target_cents) is distinct from w.below_target then
    update public.outfit_price_watches set below_target=(amount <= w.target_cents) where collection_id=p_collection;
    if amount <= w.target_cents then
      insert into public.outfit_price_alerts(collection_id,user_id,target_cents,total_cents,currency)
      values(p_collection,w.user_id,w.target_cents,amount,w.currency);
    end if;
  end if;
end $$;

create function public.wearit_watch_set(p_user uuid,p_collection uuid,p_target integer) returns void
language plpgsql security definer set search_path='' as $$
declare count_all integer; count_keys integer; market_count integer; unit text;
begin
  perform 1 from public.outfit_collections where id=p_collection and user_id=p_user for update;
  if not found then raise exception 'watch_collection_missing'; end if;
  select count(*),count(distinct listing_key),count(distinct payload->>'market'),min(payload->>'currency')
    into count_all,count_keys,market_count,unit from public.wearit_watch_products(p_user,p_collection);
  if count_all not between 1 and 12 or count_keys<>count_all or market_count<>1 then raise exception 'watch_ineligible'; end if;
  insert into public.outfit_price_watches(collection_id,user_id,target_cents,currency) values(p_collection,p_user,p_target,unit)
    on conflict(collection_id) do update set target_cents=excluded.target_cents;
  insert into public.outfit_watch_listings(collection_id,product_id,listing_key,price_cents,checked_at)
    select p_collection,product_id,listing_key,(payload->>'priceCents')::bigint,(payload->>'checkedAt')::timestamptz
    from public.wearit_watch_products(p_user,p_collection)
    on conflict(collection_id,product_id) do nothing;
  perform wearit_internal.evaluate_watch(p_collection);
end $$;

-- Shopping jobs already store normalized offers before marking a search done.
-- Update all matching pieces from the same search before checking the subtotal.
create function wearit_internal.observe_outfit_prices() returns trigger
language plpgsql security definer set search_path='' as $$
declare cid uuid; changed integer;
begin
  for cid in select collection_id from public.outfit_price_watches where user_id=new.user_id order by collection_id for update loop
    with quotes as (
      select wearit_internal.watch_listing_key(o.payload) as key,o.payload from public.product_offers o
      where o.search_id=new.id and o.user_id=new.user_id
    ), latest as (
      select distinct on(key) key,(payload->>'priceCents')::bigint price,(payload->>'checkedAt')::timestamptz seen
      from quotes where key is not null order by key,seen desc,price desc
    )
    update public.outfit_watch_listings l set price_cents=q.price,checked_at=q.seen from latest q
      where l.collection_id=cid and l.listing_key=q.key and q.seen>l.checked_at and q.seen<=now()+interval '1 minute';
    get diagnostics changed = row_count;
    if changed>0 then perform wearit_internal.evaluate_watch(cid); end if;
  end loop;
  return new;
end $$;
create trigger wearit_observe_outfit_prices after update of status on public.search_history for each row
  when(new.status='done' and old.status<>'done') execute function wearit_internal.observe_outfit_prices();

-- A shopper who changes the shopping list must opt in to its new total.
create function wearit_internal.invalidate_outfit_watch() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op<>'INSERT' and old.product_id is not null then
    perform 1 from public.outfit_collections where id=old.collection_id for update;
    delete from public.outfit_price_watches where collection_id=old.collection_id;
  end if;
  if tg_op<>'DELETE' and new.product_id is not null then
    perform 1 from public.outfit_collections where id=new.collection_id for update;
    delete from public.outfit_price_watches where collection_id=new.collection_id;
  end if;
  return null;
end $$;
create trigger wearit_invalidate_outfit_watch after insert or delete or update of product_id,collection_id on public.outfit_items
  for each row execute function wearit_internal.invalidate_outfit_watch();

revoke all on function wearit_internal.watch_listing_key(jsonb),wearit_internal.quote_time(text),wearit_internal.evaluate_watch(uuid),
  wearit_internal.invalidate_outfit_watch(),wearit_internal.observe_outfit_prices(),
  public.wearit_watch_products(uuid,uuid),public.wearit_watch_set(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.wearit_watch_products(uuid,uuid),public.wearit_watch_set(uuid,uuid,integer) to service_role;
