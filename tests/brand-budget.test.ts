import test from "node:test";
import assert from "node:assert/strict";
import { falBudget } from "../src/lib/brands/test-budget";
test("Live test mode shares a hard three-dollar cumulative ceiling with ordinary brand fal work", () => {
  assert.equal(
    falBudget({
      ENABLE_LIVE_GENERATION_TESTS: "true",
      FAL_APPLICATION_BUDGET_USD: "25",
      FAL_LIVE_TEST_BUDGET_USD: "500",
    }).ceiling,
    3,
  );
  assert.equal(
    falBudget({
      ENABLE_LIVE_GENERATION_TESTS: "true",
      FAL_APPLICATION_BUDGET_USD: "25",
    }).ceiling,
    0,
  );
  assert.equal(
    falBudget({
      ENABLE_LIVE_GENERATION_TESTS: "true",
      FAL_APPLICATION_BUDGET_USD: "2",
      FAL_LIVE_TEST_BUDGET_USD: "3",
    }).ceiling,
    2,
  );
  assert.equal(falBudget({ FAL_APPLICATION_BUDGET_USD: "25" }).ceiling, 25);
});
