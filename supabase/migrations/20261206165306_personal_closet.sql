-- Closet photos are normalized garment thumbnails. Keeping the bounded JPEG in
-- the private owner row makes uploads, retries, deletion and account erasure atomic.
create table public.closet_garments (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  category text not null check (category in ('tops','bottoms','one-pieces','shoes','bags','accessories')),
  photo bytea check (octet_length(photo) between 1 and 3145728),
  has_photo boolean generated always as (photo is not null) stored,
  source_product_id uuid references public.saved_products on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id,id)
);
create unique index closet_source_product on public.closet_garments(source_product_id,user_id)
  where source_product_id is not null;
alter table public.outfit_collections
  add column market text check (market in ('US','GB','CA','AU')),
  add column budget_cents integer check (budget_cents between 0 and 10000000),
  add column save_request_key uuid,
  add column save_request jsonb,
  add unique (user_id,id), add unique (user_id,save_request_key);
create table public.outfit_pins (
  user_id uuid not null, collection_id uuid not null, garment_id uuid not null,
  primary key (user_id,collection_id,garment_id),
  foreign key (user_id,collection_id) references public.outfit_collections(user_id,id) on delete cascade,
  foreign key (user_id,garment_id) references public.closet_garments(user_id,id) on delete cascade
);
create index outfit_pins_garment on public.outfit_pins(user_id,garment_id);
alter table public.closet_garments enable row level security;
alter table public.outfit_pins enable row level security;
revoke all on public.closet_garments,public.outfit_pins from public,anon,authenticated;
grant all on public.closet_garments,public.outfit_pins to service_role;

-- A single metadata document keeps the closet complete beyond PostgREST's row
-- limit and avoids loading any photo bytes while browsing the wardrobe.
create function public.closet_contents(owner_id uuid, include_pins boolean)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'garments',coalesce((
      select jsonb_agg(jsonb_build_object('id',id,'name',name,'category',category,
        'photoId',case when has_photo then id end) order by created_at desc,id)
      from public.closet_garments where user_id=owner_id
    ),'[]'::jsonb),
    'pins',coalesce((
      select jsonb_agg(jsonb_build_object('collection_id',collection_id,'garment_id',garment_id))
      from public.outfit_pins where include_pins and user_id=owner_id
    ),'[]'::jsonb)
  )
$$;

create function public.closet_add_garment(owner_id uuid, garment_id uuid, title text, garment_category text, jpeg bytea)
returns uuid language plpgsql security invoker set search_path='' as $$
declare old public.closet_garments;
begin
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || 'closet',0));
  select * into old from public.closet_garments where user_id=owner_id and id=garment_id;
  if found then
    if old.name<>title or old.category<>garment_category or old.photo is distinct from jpeg then
      raise exception 'closet_key_conflict';
    end if;
    return old.id;
  end if;
  if jpeg is not null and (select count(*) from public.closet_garments where user_id=owner_id and has_photo)>=100 then
    raise exception 'closet_photo_limit';
  end if;
  insert into public.closet_garments(user_id,id,name,category,photo)
    values(owner_id,garment_id,title,garment_category,jpeg);
  return garment_id;
end $$;

create function public.closet_save_outfit(owner_id uuid, request_key uuid, title text, shopping_market text,
  maximum_cents integer, garment_ids uuid[], offer_ids uuid[], collection_limit integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  request_data jsonb;
  existing public.outfit_collections;
  new_id uuid;
  offer record;
  product_id uuid;
  item_cost numeric;
  total numeric := 0;
  offers_seen integer := 0;
  currency text;
  links text[] := '{}';
  uri text;
begin
  currency := case shopping_market when 'US' then 'USD' when 'GB' then 'GBP' when 'AU' then 'AUD' when 'CA' then 'CAD' end;
  if currency is null or maximum_cents is null or maximum_cents not between 0 and 10000000
    or garment_ids is null or offer_ids is null or cardinality(garment_ids)>12 or cardinality(offer_ids)>4
    or cardinality(garment_ids)+cardinality(offer_ids)=0
    or cardinality(garment_ids)<>(select count(distinct id) from unnest(garment_ids) id)
    or cardinality(offer_ids)<>(select count(distinct id) from unnest(offer_ids) id)
    then raise exception 'closet_bad_selection'; end if;
  request_data := jsonb_build_object('name',title,'market',shopping_market,'budget',maximum_cents,
    'garments',to_jsonb(garment_ids),'offers',to_jsonb(offer_ids));
  -- Same lock as the original collection creator: both routes share the plan quota.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || 'collections',0));
  select * into existing from public.outfit_collections where user_id=owner_id and save_request_key=request_key;
  if found then
    if existing.save_request<>request_data then raise exception 'closet_key_conflict'; end if;
    return existing.id;
  end if;
  if (select count(*) from public.closet_garments where user_id=owner_id and id=any(garment_ids))<>cardinality(garment_ids)
    then raise exception 'closet_garment_unavailable'; end if;
  new_id := public.wardrobe_create_collection(owner_id,title,collection_limit);
  update public.outfit_collections set market=shopping_market,budget_cents=maximum_cents,
    save_request_key=request_key,save_request=request_data where id=new_id;
  insert into public.outfit_pins(user_id,collection_id,garment_id)
    select owner_id,new_id,id from unnest(garment_ids) id;
  for offer in
    select o.id,o.payload from public.product_offers o join public.search_history s on s.id=o.search_id
    where o.id=any(offer_ids) and o.user_id=owner_id and s.user_id=owner_id and s.market=shopping_market
    order by o.id
  loop
    offers_seen := offers_seen+1;
    uri := offer.payload->>'url';
    if offer.payload->>'market' is distinct from shopping_market or offer.payload->>'currency' is distinct from currency
      or uri is null or uri !~* '^https://([a-z0-9-]+\.)+[a-z0-9-]+([/?#]|$)'
      or uri ~* '^https://([a-z0-9-]+\.)*google\.[a-z.]+([/?#]|$)' or uri=any(links)
      then raise exception 'closet_offer_unavailable'; end if;
    links := array_append(links,uri);
    if coalesce(offer.payload->>'totalCents',offer.payload->>'priceCents','') !~ '^[0-9]{1,12}$'
      then raise exception 'closet_offer_unavailable'; end if;
    item_cost := coalesce(offer.payload->>'totalCents',offer.payload->>'priceCents')::numeric;
    total := total+item_cost;
    if total>maximum_cents then raise exception 'closet_over_budget'; end if;
    insert into public.saved_products(user_id,offer_id,payload)
      values(owner_id,offer.id,offer.payload || jsonb_build_object('id',offer.id))
      on conflict(user_id,offer_id) do update set payload=excluded.payload returning id into product_id;
    insert into public.outfit_items(user_id,collection_id,product_id) values(owner_id,new_id,product_id);
  end loop;
  if offers_seen<>cardinality(offer_ids) then raise exception 'closet_offer_unavailable'; end if;
  return new_id;
end $$;

create function public.closet_mark_owned(owner_id uuid, outfit_id uuid, saved_id uuid, chosen_category text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare owned_id uuid; item_id uuid; product jsonb; kind text; pin_count integer; already_pinned boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || 'closet',0));
  perform 1 from public.outfit_collections where user_id=owner_id and id=outfit_id for update;
  if not found then raise exception 'closet_offer_unavailable'; end if;
  select id into owned_id from public.closet_garments where user_id=owner_id and source_product_id=saved_id;
  select count(*),coalesce(bool_or(garment_id=owned_id),false) into pin_count,already_pinned
    from public.outfit_pins where user_id=owner_id and collection_id=outfit_id;
  select item.id,p.payload into item_id,product from public.outfit_items item
    join public.saved_products p on p.id=item.product_id
    where p.id=saved_id and p.user_id=owner_id and item.user_id=owner_id and item.collection_id=outfit_id for update;
  if not found then
    if already_pinned then return outfit_id; end if;
    raise exception 'closet_offer_unavailable';
  end if;
  if pin_count>=12 and not already_pinned then raise exception 'closet_pin_limit'; end if;
  if owned_id is null then
    kind := coalesce(chosen_category,product->>'category');
    if kind is null or kind not in ('tops','bottoms','one-pieces','shoes','bags','accessories')
      then raise exception 'closet_category_needed'; end if;
    insert into public.closet_garments(user_id,id,name,category,source_product_id)
      values(owner_id,gen_random_uuid(),left(product->>'title',80),kind,saved_id) returning id into owned_id;
  end if;
  insert into public.outfit_pins(user_id,collection_id,garment_id) values(owner_id,outfit_id,owned_id) on conflict do nothing;
  delete from public.outfit_items where id=item_id and user_id=owner_id;
  return outfit_id;
end $$;

revoke all on function public.closet_contents(uuid,boolean),public.closet_add_garment(uuid,uuid,text,text,bytea),
  public.closet_save_outfit(uuid,uuid,text,text,integer,uuid[],uuid[],integer),
  public.closet_mark_owned(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.closet_contents(uuid,boolean),public.closet_add_garment(uuid,uuid,text,text,bytea),
  public.closet_save_outfit(uuid,uuid,text,text,integer,uuid[],uuid[],integer),
  public.closet_mark_owned(uuid,uuid,uuid,text) to service_role;
