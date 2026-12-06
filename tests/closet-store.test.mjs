import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { alice, bob, schema, seedUsers } from "./platform-fixture.mjs";

let db;
before(async () => {
  db = await PGlite.create();
  await db.exec(schema);
});
beforeEach(async () => {
  await db.exec("reset role; delete from auth.users;" + seedUsers);
});
after(async () => {
  await db.close();
});

async function first(query, args = []) {
  return (await db.query(query, args)).rows[0];
}
async function garment(owner = alice, id = randomUUID(), photo = null) {
  return (
    await first(
      "select public.closet_add_garment($1,$2,'My jeans','bottoms',$3::text::bytea) as id",
      [owner, id, photo],
    )
  ).id;
}
async function offer(changes = {}, owner = alice, market = "US") {
  const search = await first(
    "insert into search_history(user_id,request_key,mode,provider,market,label,status) values ($1,gen_random_uuid(),'text','dataforseo',$2,'Sneakers','done') returning id",
    [owner, market],
  );
  const payload = {
    title: "Leather sneakers",
    category: "shoes",
    merchant: "Shop",
    url: "https://shop.example/sneakers",
    market,
    priceCents: 5000,
    shippingCents: 400,
    totalCents: 5400,
    currency: "USD",
    ...changes,
  };
  return (
    await first(
      "insert into product_offers(user_id,search_id,position,payload) values ($1,$2,1,$3) returning id",
      [owner, search.id, JSON.stringify(payload)],
    )
  ).id;
}
async function save({
  owner = alice,
  key = randomUUID(),
  title = "Weekend",
  market = "US",
  budget = 10000,
  pins = [],
  offers = [],
  limit = 3,
}) {
  return (
    await first(
      "select public.closet_save_outfit($1,$2,$3,$4,$5,$6,$7,$8) as id",
      [owner, key, title, market, budget, pins, offers, limit],
    )
  ).id;
}
async function own(collection, product, owner = alice, category = null) {
  return (
    await first("select public.closet_mark_owned($1,$2,$3,$4) as id", [
      owner,
      collection,
      product,
      category,
    ])
  ).id;
}
test("private photo and garment IDs are owner scoped and retries preserve the original", async () => {
  const id = randomUUID(),
    photo = "\\xffd8ff";
  await garment(alice, id, photo);
  await garment(alice, id, photo);
  await garment(bob, id);
  await assert.rejects(garment(alice, id), /closet_key_conflict/);
  assert.deepEqual(
    await first(
      "select encode(photo,'hex') as jpeg,has_photo from closet_garments where user_id=$1 and id=$2",
      [alice, id],
    ),
    { jpeg: "ffd8ff", has_photo: true },
  );
  const outfit = await save({ pins: [id], budget: 0 });
  const contents = await first(
    "select public.closet_contents($1,true) as closet",
    [alice],
  );
  assert.deepEqual(contents.closet, {
    garments: [{ id, name: "My jeans", category: "bottoms", photoId: id }],
    pins: [{ collection_id: outfit, garment_id: id }],
  });
  const other = await first(
    "select public.closet_contents($1,true) as closet",
    [bob],
  );
  assert.deepEqual(other.closet, {
    garments: [{ id, name: "My jeans", category: "bottoms", photoId: null }],
    pins: [],
  });
  await db.query("delete from closet_garments where user_id=$1 and id=$2", [
    bob,
    id,
  ]);
  assert.equal(
    (
      await first(
        "select count(*)::int as n from outfit_pins where collection_id=$1",
        [outfit],
      )
    ).n,
    1,
  );
  await db.query("delete from closet_garments where user_id=$1 and id=$2", [
    alice,
    id,
  ]);
  assert.equal(
    (
      await first(
        "select count(*)::int as n from outfit_pins where collection_id=$1",
        [outfit],
      )
    ).n,
    0,
  );
});
test("restricted tables and write RPCs deny browser roles", async () => {
  for (const role of ["authenticated", "anon"]) {
    await db.exec("set role " + role);
    await assert.rejects(
      db.query("select public.closet_contents($1,true)", [alice]),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select photo from public.closet_garments"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from public.outfit_pins"),
      /permission denied/,
    );
    await assert.rejects(garment(), /permission denied/);
    await assert.rejects(save({ pins: [randomUUID()] }), /permission denied/);
    await db.exec("reset role");
  }
});
test("an outfit saves owned and shoppable pieces atomically and retries reuse the same collection", async () => {
  const bought = await offer(),
    key = randomUUID();
  await db.exec("set role service_role");
  const pin = await garment();
  const args = { pins: [pin], offers: [bought], key, budget: 5400 };
  const outfit = await save(args);
  assert.equal(await save(args), outfit);
  await assert.rejects(save({ ...args, budget: 6000 }), /closet_key_conflict/);
  assert.deepEqual(
    await first(
      "select name,market,budget_cents from outfit_collections where id=$1",
      [outfit],
    ),
    { name: "Weekend", market: "US", budget_cents: 5400 },
  );
  assert.deepEqual(
    await first("select garment_id from outfit_pins where collection_id=$1", [
      outfit,
    ]),
    { garment_id: pin },
  );
  assert.deepEqual(
    await first(
      "select p.offer_id,p.payload->>'id' as stored_id from saved_products p join outfit_items i on i.product_id=p.id where i.collection_id=$1",
      [outfit],
    ),
    { offer_id: bought, stored_id: bought },
  );
  assert.equal(
    (await first("select count(*)::int as n from outfit_collections")).n,
    1,
  );
});
test("budget includes known delivery and missing pieces must have owned search results, valid currency and merchant links", async () => {
  const pin = await garment(),
    good = await offer();
  await assert.rejects(
    save({ pins: [pin], offers: [good], budget: 5399 }),
    /closet_over_budget/,
  );
  await assert.rejects(
    save({ pins: [await garment(bob)], offers: [good] }),
    /closet_garment_unavailable/,
  );
  await assert.rejects(
    save({ pins: [pin], offers: [await offer({}, bob)] }),
    /closet_offer_unavailable/,
  );
  await assert.rejects(
    save({ pins: [pin], offers: [good], market: "GB" }),
    /closet_offer_unavailable/,
  );
  for (const invalid of [
    { currency: "CAD" },
    { market: "GB" },
    { totalCents: null, priceCents: null },
    { url: null },
    { url: "https://www.google.co.uk/shopping/123" },
  ])
    await assert.rejects(
      save({ offers: [await offer(invalid)] }),
      /closet_offer_unavailable/,
    );
  await assert.rejects(save({ offers: [good, good] }), /closet_bad_selection/);
  await assert.rejects(save({ pins: [] }), /closet_bad_selection/);
  await assert.rejects(
    save({ pins: [pin], offers: [good, await offer()] }),
    /closet_offer_unavailable/,
  );
  for (const table of [
    "outfit_collections",
    "outfit_items",
    "outfit_pins",
    "saved_products",
  ]) {
    assert.equal((await first("select count(*)::int as n from " + table)).n, 0);
  }
});
test("owned-only outfits have zero purchase cost and both collection creators enforce the same plan quota", async () => {
  const pin = await garment();
  const id = await save({ pins: [pin], budget: 0 });
  assert.ok(id);
  await first(
    "select public.wardrobe_create_collection($1,'Existing collection',3)",
    [alice],
  );
  const args = { pins: [pin], key: randomUUID() };
  const third = await save(args);
  assert.equal(await save(args), third);
  await assert.rejects(save({ pins: [pin] }), /collection_limit/);
});
test("marking a purchase owned preserves the 12-pin limit and allows an already-pinned purchase at the limit", async () => {
  const pins = [];
  for (let i = 0; i < 12; i++) pins.push(await garment());
  const bought = await offer();
  const full = await save({ pins, offers: [bought] });
  const { id: product } = await first(
    "select id from saved_products where offer_id=$1",
    [bought],
  );
  await assert.rejects(own(full, product), /closet_pin_limit/);
  assert.equal(
    (
      await first(
        "select count(*)::int as n from closet_garments where source_product_id=$1",
        [product],
      )
    ).n,
    0,
  );
  assert.equal(
    (
      await first(
        "select count(*)::int as n from outfit_items where collection_id=$1 and product_id=$2",
        [full, product],
      )
    ).n,
    1,
  );

  const eleven = pins.slice(0, 11);
  const room = await save({ pins: eleven, offers: [bought] });
  assert.equal(await own(room, product), room);
  assert.equal(await own(room, product), room);
  const { id: owned } = await first(
    "select id from closet_garments where source_product_id=$1",
    [product],
  );
  const mixed = await save({ pins: [...eleven, owned], offers: [bought] });
  assert.equal(await own(mixed, product), mixed);
  assert.equal(
    (
      await first(
        "select count(*)::int as n from outfit_pins where collection_id=$1",
        [mixed],
      )
    ).n,
    12,
  );
});
test("marking an item owned converts only that collection, and reuses a garment across retries and other looks", async () => {
  const bought = await offer(),
    a = await save({ offers: [bought] }),
    b = await save({ offers: [bought] });
  const { id: p } = await first(
    "select id from saved_products where offer_id=$1",
    [bought],
  );
  const unrelated = await save({ pins: [await garment()] });
  await assert.rejects(own(unrelated, p), /closet_offer_unavailable/);
  await assert.rejects(own(a, p, bob), /closet_offer_unavailable/);
  assert.equal(await own(a, p), a);
  assert.equal(await own(a, p), a);
  assert.equal(
    (
      await first(
        "select count(*)::int as n from outfit_items where collection_id=$1",
        [b],
      )
    ).n,
    1,
  );
  assert.equal(await own(b, p), b);
  const { id: wardrobeId } = await first(
    "select id from closet_garments where source_product_id=$1",
    [p],
  );
  for (const collection of [a, b]) {
    assert.deepEqual(
      await first("select garment_id from outfit_pins where collection_id=$1", [
        collection,
      ]),
      { garment_id: wardrobeId },
    );
    assert.equal(
      (
        await first(
          "select count(*)::int as n from outfit_items where collection_id=$1",
          [collection],
        )
      ).n,
      0,
    );
  }
  assert.deepEqual(
    await first("select name,category from closet_garments where id=$1", [
      wardrobeId,
    ]),
    { name: "Leather sneakers", category: "shoes" },
  );
});
test("unknown retailer categories can be supplied and account removal deletes garments, photos and pins", async () => {
  const bought = await offer({ category: "unknown" }),
    pin = await garment(alice, randomUUID(), "\\xff");
  const outfit = await save({ offers: [bought], pins: [pin] });
  const { id: p } = await first("select id from saved_products");
  await assert.rejects(own(outfit, p), /closet_category_needed/);
  assert.equal(await own(outfit, p, alice, "accessories"), outfit);
  await db.query("delete from auth.users where id=$1", [alice]);
  assert.equal(
    (await first("select count(*)::int as n from closet_garments")).n,
    0,
  );
  assert.equal(
    (await first("select count(*)::int as n from outfit_pins")).n,
    0,
  );
});
