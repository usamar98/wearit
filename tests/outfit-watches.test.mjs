import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { alice, bob, schema, seedUsers } from "./platform-fixture.mjs";
import { normalize } from "../src/lib/shopping/normalize.ts";

test("seller offers sharing a URL preserve supplied sizes and SKU for exact price watches", () => {
  const offer = {
    title: "Cotton shirt",
    link: "https://fixture.test/shirt",
    extracted_price: 10,
    price: "$10",
    name: "Fixture",
    color: "Navy",
  };
  const result = normalize(
    "serpapi",
    "compare",
    {
      product_results: {
        stores: [
          { ...offer, size: "S", sku: "101" },
          { ...offer, size: "L", sku: "102" },
        ],
      },
    },
    "US",
  );
  assert.equal(result.length, 2);
  assert.deepEqual(result[1].variant, { size: "L", color: "Navy", sku: "102" });
});

test("outfit watches alert once per fresh, complete exact-listing crossing, exclude owned clothes and respect account boundaries", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema);
    await db.exec(seedUsers);
    const id = crypto.randomUUID();
    await db.query(
      "insert into outfit_collections(id,user_id,name) values($1,$2,'Work outfit')",
      [id, alice],
    );
    const observed = (minutes) =>
      new Date(Date.now() - minutes * 60000).toISOString();
    const shirt = {
      title: "Cotton shirt",
      url: "https://retailer.test/shirt?size=M",
      merchant: "Fixture",
      condition: "new",
      variant: { size: "M" },
      market: "US",
      currency: "USD",
      priceCents: 6000,
      checkedAt: observed(1800),
    };
    const shoes = {
      ...shirt,
      title: "Boots",
      url: "https://retailer.test/boots",
      variant: null,
      priceCents: 5000,
      checkedAt: observed(120),
    };
    async function result(user, payloads) {
      const search = crypto.randomUUID();
      await db.query(
        "insert into search_history(id,user_id,request_key,mode,provider,market,label) values($1,$2,gen_random_uuid(),'text','dataforseo','US','fixture')",
        [search, user],
      );
      const ids = [];
      for (const payload of payloads) {
        const offer = crypto.randomUUID();
        await db.query(
          "insert into product_offers(id,search_id,user_id,position,payload) values($1,$2,$3,$4,$5)",
          [offer, search, user, ids.length, JSON.stringify(payload)],
        );
        ids.push(offer);
      }
      await db.query("update search_history set status='done' where id=$1", [
        search,
      ]);
      return ids;
    }
    async function save(offer, payload) {
      const product = crypto.randomUUID();
      await db.query(
        "insert into saved_products(id,user_id,offer_id,payload) values($1,$2,$3,$4)",
        [product, alice, offer, JSON.stringify(payload)],
      );
      await db.query(
        "insert into outfit_items(user_id,collection_id,product_id) values($1,$2,$3)",
        [alice, id, product],
      );
      return product;
    }
    const [a, b] = await result(alice, [shirt, shoes]);
    await save(a, shirt);
    const savedShoes = await save(b, shoes);
    const owned = crypto.randomUUID();
    await db.query("select closet_add_garment($1,$2,'My bag','bags',null)", [
      alice,
      owned,
    ]);
    await db.query(
      "insert into outfit_pins(user_id,collection_id,garment_id) values($1,$2,$3)",
      [alice, id, owned],
    );
    const watch = (user, target) =>
      db.query("select wearit_watch_set($1,$2,$3)", [user, id, target]);
    const alerts = async () =>
      (
        await db.query(
          "select total_cents from outfit_price_alerts order by created_at",
        )
      ).rows.map((r) => Number(r.total_cents));
    await assert.rejects(watch(bob, 20000), /watch_collection_missing/);
    await watch(alice, 20000);
    assert.deepEqual(
      await alerts(),
      [],
      "A stale item blocks the entire outfit alert",
    );
    await watch(alice, 10000);
    assert.deepEqual(await alerts(), []);
    const cheap = { ...shirt, priceCents: 4000, checkedAt: observed(80) };
    await result(bob, [cheap]);
    await result(alice, [
      { ...cheap, variant: { size: "S" } },
      { ...cheap, condition: "used" },
      { ...cheap, merchant: "Other" },
      { ...cheap, url: "https://retailer.test/shirt?size=L" },
      { ...cheap, title: "Cotton shirt blue" },
      { ...cheap, market: "CA", currency: "CAD" },
      { ...cheap, checkedAt: "invalid" },
      { ...cheap, priceCents: null },
    ]);
    assert.deepEqual(await alerts(), []);
    await result(alice, [cheap]);
    assert.deepEqual(await alerts(), [9000]);
    await watch(alice, 10000);
    await result(alice, [
      { ...cheap, priceCents: 100000, checkedAt: observed(85) },
    ]);
    await result(alice, [{ ...cheap, checkedAt: observed(70) }]);
    assert.deepEqual(await alerts(), [9000]);
    await result(alice, [
      { ...cheap, priceCents: 6000, checkedAt: observed(60) },
    ]);
    await result(alice, [
      { ...shoes, priceCents: 4000, checkedAt: observed(50) },
    ]);
    assert.deepEqual(await alerts(), [9000, 10000]);
    await db.query(
      "delete from outfit_items where collection_id=$1 and product_id=$2",
      [id, savedShoes],
    );
    assert.deepEqual(
      (await db.query("select * from outfit_price_watches")).rows,
      [],
    );
    const fallback = {
      ...shoes,
      url: "https://www.google.com/shopping/product/12",
    };
    const [untrackable] = await result(alice, [fallback]);
    await save(untrackable, fallback);
    await assert.rejects(watch(alice, 10000), /watch_ineligible/);
    await db.exec("set role authenticated");
    await assert.rejects(watch(alice, 10000), /permission denied/);
    await assert.rejects(
      db.query("select * from outfit_price_alerts"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
