import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { alice, bob, schema, seedUsers } from "./platform-fixture.mjs";
import {
  sample,
  withBudget,
  total,
  draftSchema,
  downloadText,
} from "../src/lib/outfits/model.ts";
import {
  variantSchema,
  passLooks,
  ranked,
  matched,
} from "../src/lib/outfits/catalog.ts";
import { paidDetails, passApp } from "../src/lib/outfits/payment.ts";

test("a free look counts known delivery once, excludes owned prices and never treats missing prices as free", () => {
  const d = sample(0, randomUUID());
  assert.equal(total(d).remaining, 800);
  assert.doesNotMatch(downloadText(d), /Black strap heels/);
  d.pieces[1].owned = false;
  assert.equal(total(d).remaining, -3800);
  assert.equal(total(withBudget(d)).remaining, 1000);
  d.pieces[2].owned = true;
  d.pieces[2].item.shipping = 500;
  d.pieces[3].item.shipping = 150;
  assert.equal(total(d).remaining, -350);
  assert.equal(withBudget(d).pieces[2].owned, true);
  d.pieces[1].item.cents = null;
  assert.equal(total(d).remaining, null);
  assert.equal(withBudget(d), d);
  d.pieces[1].item.url = "javascript:void(0)";
  assert.equal(draftSchema.safeParse(d).success, false);
});

test("only fresh USD stock matching size, event, constraints and verified prices can unlock two alternatives", () => {
  const d = sample(1, randomUUID());
  d.size = "M";
  d.date = new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10);
  d.pieces.forEach((row, i) => (row.owned = i !== 0));
  const feed = ["Olive satin midi", "Silk dress", "Satin gown"].map((name, i) =>
    variantSchema.parse({
      kind: "Dress",
      name,
      size: "M",
      shipping: 500,
      checked: new Date().toISOString(),
      arrives: d.date,
      currency: "USD",
      cents: 7000 + i * 500,
      occasions: ["Wedding guest"],
      inStock: true,
      merchant: "Fixture",
      url: "https://fixture.store/dress" + i,
      image: "https://encrypted-tbn0.gstatic.com/" + i,
      fitting: "one-pieces",
    }),
  );
  const row = d.pieces[0];
  d.pieces[0] = matched(row, ranked(row, d, feed));
  const looks = passLooks(d, feed);
  assert.equal(looks.length, 3);
  assert.ok(looks.every((l) => l.pieces[1].owned && total(l).remaining >= 0));
  for (const invalid of [
    { inStock: false },
    { checked: "2000-01-01T00:00:00.000Z" },
    { size: "S" },
    { arrives: undefined },
    { image: "https://other.store/garment" },
    { cents: 20000 },
    { occasions: ["Dinner date"] },
    { name: "Silk dress" },
  ]) {
    assert.equal(
      passLooks(d, [feed[0], feed[1], { ...feed[2], ...invalid }]),
      null,
    );
  }
  d.pieces[0].item.cents = 1;
  assert.equal(passLooks(d, feed), null);
  d.flats = true;
  d.shoeSize = "7";
  assert.deepEqual(
    ranked(d.pieces[1], d, [
      { ...feed[0], kind: "Shoes", size: "7", flat: false },
    ]),
    [],
  );
});
test("the signed Stripe session must match the buyer, price and currency", () => {
  const base = {
    mode: "payment",
    metadata: { app: passApp, user_id: alice, pass_id: randomUUID() },
    customer: "cus_1",
    payment_intent: "pi_1",
    client_reference_id: alice,
    amount_subtotal: 700,
    amount_total: 755,
    total_details: { amount_tax: 55 },
    currency: "usd",
    payment_status: "paid",
  };
  const read = (change = {}) => paidDetails({ ...base, ...change });
  assert.equal(read()?.user, alice);
  assert.equal(read({ payment_status: "unpaid" }), null);
  for (const mismatch of [
    { amount_total: 799 },
    { amount_subtotal: 600 },
    { client_reference_id: bob },
    { currency: "gbp" },
  ])
    assert.throws(() => read(mismatch));
});
test("planner tables deny client access, budgets are atomic, paid slots belong to their buyer and failures can retry", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const pass = randomUUID(),
      first = randomUUID(),
      next = randomUUID();
    await db.query(
      "insert into outfit_passes(id,user_id,customer,looks,live,status) values ($1,$2,'cus_1','[1,2,3]',false,'paid')",
      [pass, alice],
    );
    await db.exec("set role authenticated");
    await assert.rejects(db.query("select * from app_settings"), /permission denied/);
    await assert.rejects(
      db.query("update app_settings set value = '{}' where key like 'outfit_testing:%'"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from outfit_passes"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select outfit_reserve('me',1,1,1)"),
      /permission denied/,
    );
    await db.exec("reset role; set role service_role");
    const reserve = async (bucket) =>
      (await db.query("select outfit_reserve($1,0.2,0.4,1) ok", [bucket]))
        .rows[0];
    assert.deepEqual(await reserve("me"), { ok: true });
    await assert.rejects(reserve("me"), /Daily allowance/);
    assert.deepEqual(await reserve("other"), { ok: true });
    assert.deepEqual(await reserve("last"), { ok: false });
    const claim = async (user, id) =>
      (
        await db.query("select outfit_preview_claim($1,$2,$3,'dress') ok", [
          user,
          pass,
          id,
        ])
      ).rows[0].ok;
    assert.equal(await claim(bob, first), false);
    assert.equal(await claim(alice, first), true);
    assert.equal(await claim(alice, first), false);
    await db.query("update outfit_previews set state='failed' where id=$1", [
      first,
    ]);
    assert.equal(await claim(alice, next), true);
    await db.query("update outfit_previews set state='deleted' where id=$1", [
      next,
    ]);
    assert.equal(await claim(alice, randomUUID()), true);
    assert.equal(await claim(alice, randomUUID()), false);
  } finally {
    await db.close();
  }
});
