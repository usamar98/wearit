import test from "node:test";
import assert from "node:assert/strict";
import { featuredPublicAds, searchPublicAdIndex } from "../src/lib/brands/public-ad-index";
import records from "../src/lib/brands/public-ad-records.json";
import { publicAdRecord, publicMarkets } from "../src/lib/brands/public-radar";

test("archive search matches the product and documented market together", () => {
  const france = searchPublicAdIndex("Linen Trousers", "FR");
  assert.equal(france.length, 1);
  assert.equal(france[0].advertiser, "UNIQLO");
  assert.equal(france[0].media?.url, "https://www.youtube-nocookie.com/embed/-do5ajTvYSM");
  assert.deepEqual(searchPublicAdIndex("linen trousers", "US"), []);
  assert.deepEqual(searchPublicAdIndex("linen refrigerators", "FR"), []);
  assert.deepEqual(searchPublicAdIndex("...", "ALL"), []);
  assert.equal(searchPublicAdIndex("levi's jeans", "US")[0].id, "youtube:CnCptDfPxpE");
  assert.equal(searchPublicAdIndex("haadi", "ALL").length, 0);
  assert.ok(searchPublicAdIndex("Eid", "PK").some(ad => ad.advertiser === "Limelight"));
});

test("archived creatives have unique source IDs, evidence and specific markets", () => {
  assert.equal(new Set(records.map(record => record.video)).size, records.length);
  for (const record of records) {
    assert.match(record.video, /^[a-zA-Z0-9_-]{11}$/);
    assert.ok(record.markets.length);
    for (const market of record.markets) assert.ok(market !== "ALL" && Object.hasOwn(publicMarkets, market));
    assert.match(record.evidence, /^(?:shorts$|instream$|https:\/\/)/);
  }
});

test("the featured shelf selects one published creative per platform", () => {
  const featured = featuredPublicAds();
  assert.deepEqual(featured.map(ad => [ad.platform, ad.media?.kind]), [
    ["Meta", "image"], ["TikTok", "video"], ["YouTube", "youtube"],
  ]);
  assert.equal(new Set(featured.map(ad => ad.advertiser)).size, 3);
  assert.ok(featured.every(ad => ad.provenance === "archive"));
  const [marame] = searchPublicAdIndex("Marame jumper", "GB");
  assert.equal(featured[0].id, marame.id);
  assert.deepEqual(searchPublicAdIndex("Marame", "US"), []);
});

test("TikTok campaign previews use the platform's published videos and documented markets", () => {
  const [cargos] = searchPublicAdIndex("cargo pants", "GB");
  assert.equal(cargos.advertiser, "Bee Inspired");
  assert.equal(cargos.platform, "TikTok");
  assert.equal(cargos.provenance, "archive");
  assert.equal(cargos.media?.kind, "video");
  assert.match(cargos.media!.url, /^https:\/\/lf-tt4b\.tiktokcdn\.com\/obj\/.+\.mp4$/);
  assert.match(cargos.source, /^https:\/\/ads\.tiktok\.com\/business\/.+bee-inspired/);
  assert.equal(searchPublicAdIndex("TikTok Moncler jacket", "IT")[0].advertiser, "Moncler");
  assert.equal(searchPublicAdIndex("Moncler Bubble Up", "FR")[0].platform, "TikTok");
  assert.deepEqual(searchPublicAdIndex("Moncler", "US"), []);
  assert.deepEqual(searchPublicAdIndex("Bee Inspired", "PK"), []);
});

test("every archived campaign can be kept in the public ad notebook", () => {
  for (const campaign of searchPublicAdIndex("fashion", "ALL")) {
    assert.equal(publicAdRecord(campaign.source)?.href, campaign.source);
  }
  assert.equal(publicAdRecord("https://ads.tiktok.com/business/unknown"), null);
  assert.equal(publicAdRecord("https://example.com/cases/marame"), null);
  assert.equal(publicAdRecord("https://www.fundalmedia.dk/cases/marame/?ref=homepage")?.label, "Marame Meta campaign");
  assert.equal(publicAdRecord("https://adlibrary.api.bingads.microsoft.com/api/v1/Ads/2345")?.label, "Microsoft ad 2345");
});
