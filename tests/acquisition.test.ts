import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allocateBudget,
  centsFromInput,
  deliveredPrice,
  pieceQuery,
} from "../src/lib/acquisition/planning";
import { collectionByPath } from "../src/lib/acquisition/looks";
import { markets, queryLimit, type Market } from "../src/lib/shopping/types";

test("budget inputs preserve cents and reject scientific notation and unsupported precision", () => {
  for (const [value, expected] of [
    ["0", 0],
    ["0.01", 1],
    ["99.90", 9990],
    [" 100000.00 ", 10000000],
    ["100000.01", null],
    ["", null],
    ["-2", null],
    ["1.001", null],
    ["NaN", null],
    ["1e2", null],
  ] as const)
    assert.equal(centsFromInput(value), expected);
});
test("weighted category caps add up after reserves and wardrobe exclusions", () => {
  const pieces = [
    { name: "Coat", weight: 50 },
    { name: "Boots", weight: 30 },
    { name: "Bag", weight: 20 },
  ];
  assert.deepEqual(allocateBudget(9999, 999, pieces.slice(1)), [
    { name: "Boots", cents: 5400 },
    { name: "Bag", cents: 3600 },
  ]);
  assert.deepEqual(allocateBudget(1, 0, pieces), [
    { name: "Coat", cents: 1 },
    { name: "Boots", cents: 0 },
    { name: "Bag", cents: 0 },
  ]);
  for (let budget = 20; budget <= 15000; budget += 31) {
    assert.equal(
      allocateBudget(budget, 10, pieces).reduce((sum, p) => sum + p.cents, 10),
      budget,
    );
  }
  assert.deepEqual(allocateBudget(100, 100, pieces), []);
  assert.deepEqual(allocateBudget(100, 0, []), []);
});
test("decimal search caps survive the live search budget parser in all markets", () => {
  for (const code of Object.keys(markets) as Market[])
    assert.equal(
      queryLimit(pieceQuery({ name: "Coat", cents: 1987 }, code), code),
      19.87,
    );
});
test("each seasonal planner has two specific plans and its own live stylist occasion", () => {
  const seasonal = Object.entries(collectionByPath)
    .filter(([path]) => path.startsWith("/occasions/"))
    .map(([, c]) => c);
  assert.equal(seasonal.length, 5);
  assert.equal(new Set(seasonal.map((c) => c.occasion)).size, 5);
  const names = seasonal.flatMap((c) => c.looks.map((l) => l.name));
  assert.equal(new Set(names).size, 10);
  for (const c of seasonal)
    for (const l of c.looks) assert.equal(l.pieces.length, 3);
});
test("an unknown delivery cost cannot win a price comparison", () => {
  assert.equal(deliveredPrice("20", ""), null);
  assert.equal(deliveredPrice("19.99", "0"), 1999);
  assert.equal(deliveredPrice("19.99", "5.21"), 2520);
});
