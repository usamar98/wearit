import assert from "node:assert/strict";
import test from "node:test";
import { publicPages } from "../src/lib/seo/registry";
import { upcomingOccasions } from "../src/lib/upcoming-occasions";

test("a holiday stays visible through its calendar day and rolls over across New Year", () => {
  const datesOn = (date: string) =>
    upcomingOccasions(new Date(date)).map((occasion) => occasion.date);
  assert.deepEqual(datesOn("2026-12-25T23:59:59.999Z"), [
    "2026-12-25",
    "2026-12-31",
    "2027-02-14",
  ]);
  assert.deepEqual(datesOn("2026-12-26T00:00:00Z"), [
    "2026-12-31",
    "2027-02-14",
    "2027-03-17",
  ]);
  assert.deepEqual(datesOn("2027-01-01T00:00:00Z"), [
    "2027-02-14",
    "2027-03-17",
    "2027-05-09",
  ]);
});

test("movable holidays use the right weekday and all calendar links lead to published pages", () => {
  assert.equal(
    upcomingOccasions(new Date("2027-11-01T00:00:00Z"))[0].date,
    "2027-11-25",
  );
  assert.equal(
    upcomingOccasions(new Date("2028-11-01T00:00:00Z"))[0].date,
    "2028-11-23",
  );
  for (let month = 0; month < 12; month++) {
    const listing = upcomingOccasions(new Date(Date.UTC(2028, month, 1)));
    assert.equal(new Set(listing.map((occasion) => occasion.title)).size, 3);
    for (const occasion of listing)
      assert.ok(publicPages.has(occasion.href), occasion.href);
  }
});
