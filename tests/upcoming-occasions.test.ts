import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { publicPages } from "../src/lib/seo/registry";
import { homepageOccasions } from "../src/lib/upcoming-occasions";

test("a holiday stays visible through its calendar day and rolls over across New Year", () => {
  const datesOn = (date: string) =>
    homepageOccasions(new Date(date)).calendar.map((occasion) => occasion.date);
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
    homepageOccasions(new Date("2027-11-01T00:00:00Z")).calendar[0].date,
    "2027-11-25",
  );
  assert.equal(
    homepageOccasions(new Date("2028-11-01T00:00:00Z")).calendar[0].date,
    "2028-11-23",
  );
  for (let month = 0; month < 12; month++) {
    const listing = homepageOccasions(new Date(Date.UTC(2028, month, 1))).calendar;
    assert.equal(new Set(listing.map((occasion) => occasion.title)).size, 3);
    for (const occasion of listing)
      assert.ok(publicPages.has(occasion.href), occasion.href);
  }
});

test("the carousel opens on the nearest occasion and keeps both holidays in date order", () => {
  const christmas = "Christmas dinner";
  const newYear = "New Year’s Eve party";
  const evergreen = ["Garden wedding", "Cocktail party", "Birthday dinner"];
  const scenarios = [
    {
      times: ["2026-12-06T12:00:00Z", "2026-12-25T23:59:59.999Z"],
      seasonal: [christmas, newYear],
      dates: ["2026-12-25", "2026-12-31"],
    },
    {
      times: ["2026-12-26T00:00:00Z", "2026-12-31T23:59:59.999Z"],
      seasonal: [newYear, christmas],
      dates: ["2026-12-31", "2027-12-25"],
    },
    {
      times: ["2027-01-01T00:00:00Z"],
      seasonal: ["Valentine’s Day dinner", christmas, newYear],
      dates: ["2027-02-14", "2027-12-25", "2027-12-31"],
    },
  ];
  for (const { times, seasonal, dates } of scenarios) {
    for (const now of times) {
      const { calendar, looks } = homepageOccasions(new Date(now));
      assert.equal(looks[0].date, calendar[0].date, now);
      assert.deepEqual(looks.map((look) => look.name), [...seasonal, ...evergreen], now);
      assert.deepEqual(looks.flatMap((look) => look.date ? [look.date] : []), dates, now);
    }
  }
});

test("every annual occasion can lead with a paired photo and shoppable styling notes", () => {
  const year = 2028;
  const leads = new Set<string>();
  for (let month = 0; month < 12; month++) {
    // The 25th and 26th capture both December occasions, which share a month.
    for (const day of [1, 25, 26]) {
      const { calendar, looks } = homepageOccasions(new Date(Date.UTC(year, month, day)));
      const lead = looks[0];
      leads.add(lead.name);
      assert.equal(new Set(looks.map((look) => look.photo.src)).size, looks.length, lead.name);
      assert.equal(lead.date, calendar[0].date);
      assert.equal(lead.photo.src, calendar[0].photo.src);
      assert.match(lead.photo.alt, /\bwoman\b/i);
      assert.match(lead.photo.alt, /\bman\b/i);
      assert.ok(existsSync("public" + lead.photo.src), lead.photo.src);
      assert.ok(lead.note.trim());
      assert.ok(lead.pieces.length >= 2 && lead.pieces.every((piece) => piece.trim()));
    }
  }
  assert.equal(leads.size, 9);
});
