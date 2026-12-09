import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { defaultBrief, defaultKit, firstDesign, carouselDesign, productSchema } from "../src/lib/brands/content";
import type { Asset } from "../src/lib/brands/content";
import type { CampaignPackage } from "../src/lib/brands/campaign-package";
import { completeMicroPack, microPackStatus } from "../src/lib/brands/micro-pack";

function fixture() {
  const campaign = randomUUID(), photo = randomUUID(), other = randomUUID(), clip = randomUUID();
  const product = { ...productSchema.parse({ name: "Wool jacket", asset_id: photo }), id: randomUUID() };
  const image = firstDesign(defaultKit, product, defaultBrief);
  const carousel = carouselDesign(image, product);
  function video(id: string, sourceId: string, campaignId = campaign): Asset {
    return { id, name: "Campaign video", kind: "video", mime: "video/mp4", approved: true, metadata: { campaignId, sourceId } };
  }
  const pack: CampaignPackage = {
    id: campaign, name: product.name, supportsVariants: true, brief: { ...defaultBrief, sourceAssetId: photo },
    designs: [
      { kind: "image", approved: true, variant: 2, revision: 2, design: image },
      { kind: "carousel", approved: true, revision: 4, design: carousel },
    ],
    assets: [
      { id: photo, name: product.name, kind: "image", mime: "image/png", approved: true },
      video(randomUUID(), other), video(randomUUID(), photo, randomUUID()), video(clip, photo),
    ],
  };
  return { photo, other, clip, pack };
}

test("a ready pack contains the approved source, matching clip and both matching designs only", () => {
  const { photo, pack, clip } = fixture();
  const status = microPackStatus(pack, photo, 4);
  assert.equal(status.primaryRevision, 4);
  assert.deepEqual(status.designs.map(slot => [slot.ready, slot.variant]), [[true, 2], [true, 1]]);
  assert.equal(status.video, clip);
  const result = completeMicroPack(pack, photo, clip);
  assert.deepEqual(result?.assets.map(asset => asset.id), [photo, clip]);
  assert.equal(result?.designs.length, 2);
  assert.equal(completeMicroPack(pack, photo, pack.assets[2].id), null);
});

test("a missing, unapproved or mixed-source deliverable blocks the combined export", () => {
  const { photo, other, pack, clip } = fixture();
  pack.brief.sourceAssetId = other;
  assert.equal(completeMicroPack(pack, photo), null);
  pack.brief.sourceAssetId = photo;
  pack.assets[0].approved = false;
  assert.equal(completeMicroPack(pack, photo), null);
  pack.assets[0].approved = true;
  pack.assets[3].approved = false;
  assert.equal(completeMicroPack(pack, photo), null);
  pack.assets[3].approved = true;
  pack.designs[1].design.cards[1].photo = other;
  assert.equal(completeMicroPack(pack, photo, clip), null);
  pack.designs[1].design.cards[1].photo = photo;
  pack.designs[0].approved = false;
  assert.equal(completeMicroPack(pack, photo, clip), null);
});

test("preparing another look preserves occupied draft and approved slots, including older single-slot campaigns", () => {
  const { photo, other, pack } = fixture();
  pack.designs.push({ ...pack.designs[0], variant: 1, approved: false });
  const result = microPackStatus(pack, other, 4);
  assert.deepEqual(result.designs.map(slot => [slot.kind, slot.ready, slot.variant]), [
    ["image", false, 3], ["carousel", false, 2],
  ]);
  assert.deepEqual(microPackStatus({ ...pack, supportsVariants: false }, other, 4).designs.map(slot => slot.variant), [null, null]);
  assert.equal(microPackStatus(pack, photo, 4).designs[0].variant, 2);
});
