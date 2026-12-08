import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { defaultKit } from "../src/lib/brands/content";
import {
  campaignBrief,
  creativeSchema,
  defaultPackage,
  draftCreative,
  estimatePackage,
  packageSchema,
  plannerInputs,
} from "../src/lib/brands/campaign-planner";

const product = {
  id: randomUUID(),
  name: "Linen jacket",
  category: "Outerwear",
  colors: "Ivory",
  materials: "Linen",
  asset_id: null,
};
const inputs = plannerInputs.parse({
  product: product.id,
  name: "Linen launch",
  country: "United Kingdom",
  language: "English",
  objective: "Product sales",
  platforms: ["Instagram", "TikTok"],
  audience: "Boutique customers",
  budget: "£100",
  offer: "",
  style: "Editorial",
  reference: null,
  research: null,
  keyword: "",
  season: "spring",
});
test("a text-only package keeps its requested deliverables and requires no generation credits", () => {
  const counts = packageSchema.parse({
    photos: 0,
    ads: 0,
    carousels: 0,
    videos: 0,
    headlines: 0,
    captions: 4,
  });
  const creative = creativeSchema.parse(
    draftCreative(
      inputs,
      product,
      defaultKit,
      { demand: null, ad: null },
      counts,
    ),
  );
  assert.equal(creative.captions.length, 4);
  assert.deepEqual(creative.headlines, []);
  assert.equal(creative.hooks.length, 3);
  assert.match(creative.concept, /spring/);
  assert.deepEqual(
    campaignBrief(inputs, creative, defaultKit, counts).outputs,
    ["Advertising copy"],
  );
  assert.equal(estimatePackage(counts, [], false).total, 0);
});
test("package credits follow the configured photo/video quotes and distinguish missing rates", () => {
  const quotes = [
    {
      key: "standard" as const,
      credits: 2,
      label: "Catalog",
      enabled: true,
      reason: null,
    },
    {
      key: "video-fashion-film" as const,
      credits: 5,
      label: "5s",
      enabled: true,
      reason: null,
    },
  ];
  assert.equal(estimatePackage(defaultPackage, quotes, false).total, 13);
  assert.equal(
    estimatePackage(defaultPackage, quotes.slice(1), false).total,
    null,
  );
  assert.equal(estimatePackage(defaultPackage, quotes, true).total, 0);
  assert.equal(
    packageSchema.safeParse({ ...defaultPackage, photos: -1 }).success,
    false,
  );
  assert.equal(
    packageSchema.safeParse({ ...defaultPackage, ads: 13 }).success,
    false,
  );
});
