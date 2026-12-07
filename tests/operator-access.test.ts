import assert from "node:assert/strict";
import test from "node:test";
import { hasTestAccess, isAdmin } from "../src/lib/platform/server";

test("only verified operator claims or the configured admin ID grant access", (t) => {
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    app_metadata: {},
    email_confirmed_at: "2026-12-01T00:00:00Z",
    is_anonymous: false,
    user_metadata: { wearbrief_admin: true, wearbrief_test_access: true },
  };
  const prior = process.env.ADMIN_USER_IDS;
  t.after(() => {
    if (prior === undefined) delete process.env.ADMIN_USER_IDS;
    else process.env.ADMIN_USER_IDS = prior;
  });
  delete process.env.ADMIN_USER_IDS;
  assert.equal(isAdmin(user), false);
  assert.equal(hasTestAccess(user), false);
  const tester = { ...user, app_metadata: { wearbrief_test_access: true } };
  assert.equal(hasTestAccess(tester), true);
  assert.equal(isAdmin(tester), false);
  const admin = { ...user, app_metadata: { wearbrief_admin: true } };
  assert.equal(isAdmin(admin), true);
  assert.equal(hasTestAccess(admin), false);
  for (const account of [
    { ...admin, email_confirmed_at: undefined },
    { ...admin, is_anonymous: true },
    { ...admin, app_metadata: { wearbrief_admin: "true" } },
  ]) assert.equal(isAdmin(account), false);
  process.env.ADMIN_USER_IDS = "another-id, " + user.id;
  assert.equal(isAdmin(user), true);
  assert.equal(hasTestAccess(user), false);
});
