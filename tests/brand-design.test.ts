import test from "node:test";
import assert from "node:assert/strict";
import {
  productSchema,
  defaultBrief,
  defaultKit,
  designSchema,
  firstDesign,
  carouselDesign,
  designFromPhoto,
  isCampaignPhoto,
  templates,
  formats,
  assetUrl,
} from "../src/lib/brands/content";
import { campaignCopy, copyDirection } from "../src/lib/brands/copy";

const product = {
  ...productSchema.parse({
    name: "Ribbed cardigan",
    category: "Knitwear",
    materials: "Cotton",
  }),
  id: "a2b53b84-0b45-4a50-b311-30025195a11f",
};
test("Every campaign template supports the five export sizes and keeps real merchant text editable", () => {
  assert.equal(new Set(templates.map((t) => t[0])).size, 18);
  const design = firstDesign(
    { ...defaultKit, name: "Test atelier" },
    product,
    defaultBrief,
  );
  for (const [index] of templates.entries())
    for (const format of Object.keys(formats))
      assert.ok(
        designSchema.safeParse({ ...design, template: index, format }).success,
      );
  assert.equal(design.cards[0].title, product.name);
  assert.equal(design.copy.includes("%"), false);
  assert.equal(assetUrl("", "https://example.com/foreign-image.png"), "");
  assert.ok(
    !designSchema.safeParse({
      ...design,
      cards: [
        { ...design.cards[0], photo: "https://example.com/foreign-image.png" },
      ],
    }).success,
  );
});
test("AI campaign copy accepts only closed direction labels and preserves the confirmed merchant CTA and offer", () => {
  const brief = {
    ...defaultBrief,
    offer: "10% off",
    price: "40.00 USD",
    cta: "View the cardigan",
  };
  const result = campaignCopy(product, brief, {
    opening: "question",
    angle: "detail",
    close: "detail",
  });
  assert.match(result.copy, /Cotton/);
  assert.match(result.copy, /10% off/);
  assert.match(result.copy, /40.00 USD/);
  assert.equal(result.cta, brief.cta);
  assert.equal(
    copyDirection.safeParse({
      opening: "Fabricated testimonial",
      angle: "detail",
      close: "detail",
    }).success,
    false,
  );
});

test("a campaign accepts its original, matching independent photos and its own approved outputs", () => {
  const item = { ...product, asset_id: "original" };
  const image = { id: "generated", kind: "image", approved: true, name: "Knit", mime: "image/jpeg", metadata: { productId: product.id } };
  assert.ok(isCampaignPhoto({ ...image, id: "original", kind: "product" }, item, "campaign"));
  assert.ok(isCampaignPhoto(image, item, "campaign"));
  assert.ok(isCampaignPhoto({ ...image, metadata: { ...image.metadata, campaignId: "campaign" } }, item, "campaign"));
  assert.equal(isCampaignPhoto({ ...image, approved: false }, item, "campaign"), false);
  assert.equal(isCampaignPhoto({ ...image, metadata: { productId: "other" } }, item, "campaign"), false);
  assert.equal(isCampaignPhoto({ ...image, metadata: { ...image.metadata, campaignId: "other" } }, item, "campaign"), false);
});

test("a photo handoff seeds each carousel card and keeps existing editorial choices", () => {
  const original = carouselDesign(firstDesign(defaultKit, product, defaultBrief), product);
  const chosen = "5dcba284-924b-48ae-a6a3-6ef0c92aca27";
  const updated = designFromPhoto(original, chosen);
  assert.equal(updated.cards.length, 3);
  assert.deepEqual(updated.cards.map(c => c.photo), [chosen, chosen, chosen]);
  assert.deepEqual(updated.cards.map(c => c.title), original.cards.map(c => c.title));
  assert.notEqual(original.cards[0].photo, chosen);
  assert.equal(designFromPhoto(updated, chosen), updated);
  assert.equal(designFromPhoto(original), original);
});
