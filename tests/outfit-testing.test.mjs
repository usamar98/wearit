import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  charge,
  dailyMicros,
  isTester,
  sampleLooks,
  spent,
  today,
} from "../src/lib/outfits/testing.ts";
import {
  claimTestPreview,
  sampleGarment,
} from "../src/lib/outfits/test-preview.ts";

const counter = () => ({ micros: 0, calls: 0, errors: 0 });
function initial() {
  return {
    day: today(),
    revision: randomUUID(),
    saves: [],
    usage: { photo: counter(), shop: counter(), fitting: counter() },
    passes: [{ id: randomUUID(), looks: sampleLooks(), previews: [] }],
  };
}
test("other admins, visitors and mutable profile fields never grant owner testing", () => {
  const email = "other@example.test";
  const other = {
    email,
    email_confirmed_at: new Date().toISOString(),
    id: randomUUID(),
    identities: [
      { provider: "google", identity_data: { email, email_verified: true } },
    ],
    app_metadata: { wearbrief_test_access: true, wearbrief_admin: true },
  };
  assert.equal(isTester(other), false);
  assert.equal(isTester({}), false);
  const address = process.env.WEARBRIEF_FIXTURE_OWNER;
  if (!address) return;
  const owner = { ...other, email: address };
  assert.equal(isTester(owner), true);
  assert.equal(isTester({ ...owner, is_anonymous: true }), false);
  assert.equal(isTester({ ...owner, email_confirmed_at: null }), false);
  assert.equal(
    isTester({ ...owner, app_metadata: {}, user_metadata: other.app_metadata }),
    false,
  );
  assert.equal(
    isTester({
      ...owner,
      app_metadata: {},
      identities: [
        {
          provider: "google",
          identity_data: { email: address, email_verified: false },
        },
      ],
    }),
    false,
  );
});
test("one $50 reservation balance covers all providers and denies invalid costs", () => {
  const state = initial();
  charge(state, "shop", 0.1, 8);
  charge(state, "photo", 49.125);
  charge(state, "fitting", 0.075);
  assert.equal(spent(state), 50_000_000);
  assert.equal(dailyMicros, 50_000_000);
  assert.equal(state.usage.shop.calls, 8);
  assert.throws(() => charge(state, "shop", 0.000001), /\$50/);
  for (const invalid of [0, -1, NaN, Infinity]) {
    assert.throws(() => charge(state, "fitting", invalid));
    assert.throws(() => charge(state, "shop", 1, invalid));
  }
  assert.equal(spent(state), dailyMicros);
});
test("a test pass has two idempotent preview slots, retains costs on failure, and uses only packaged samples", async () => {
  const state = initial();
  const pass = state.passes[0];
  const first = randomUUID();
  const start = (id) => claimTestPreview(state, pass.id, id, "test", 0.075);
  start(first);
  assert.throws(() => start(first));
  pass.previews[0].state = "failed";
  start(randomUUID());
  start(randomUUID());
  assert.throws(() => start(randomUUID()));
  assert.equal(spent(state), 225_000);
  for (const look of pass.looks)
    assert.match(
      await sampleGarment(look.pieces[0].item.tile),
      /^data:image\/jpeg;base64,/,
    );
  await assert.rejects(sampleGarment(11), /Invalid sample/);
});
