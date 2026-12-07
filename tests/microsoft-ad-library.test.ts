import assert from "node:assert/strict";
import test from "node:test";
import { normalizeMicrosoftAds, searchMicrosoftAdLibrary, supportsMicrosoftMarket } from "../src/lib/brands/microsoft-ad-library";

test("Microsoft library uses the ad's original assets and retains distinct source records", () => {
  const source = {
    AdId: 123, AdvertiserName: "A retailer", Title: "Running shoes", Description: "Summer collection",
    AssetJson: JSON.stringify([{ AssetType: "Image", AssetUrl: "https://www.bing.com/th?id=example" }]),
  };
  const ads = normalizeMicrosoftAds({ value: [
    { ...source, AdId: 124, AssetJson: "[]" }, source, source,
    { ...source, AdId: 125, AssetJson: JSON.stringify([
      { AssetType: "Video", AssetUrl: "https://assets.example.org/ad.mp4" },
      { AssetType: "Image", AssetUrl: "https://assets.example.org/frame.jpg" },
    ]) },
    { ...source, AdId: 127, AssetJson: JSON.stringify([{ AssetType: "Image", AssetUrl: "http://localhost/image" }]) },
  ] });
  assert.deepEqual(ads.map(ad => ad.id), ["microsoft-123", "microsoft-125", "microsoft-124", "microsoft-127"]);
  assert.deepEqual(ads[0].media, { kind: "image", url: "https://www.bing.com/th?id=example" });
  assert.equal(ads[0].source, "https://adlibrary.api.bingads.microsoft.com/api/v1/Ads/123");
  assert.deepEqual(ads[1].media, { kind: "video", url: "https://assets.example.org/ad.mp4", poster: "https://assets.example.org/frame.jpg" });
  assert.equal(ads[3].media, null);
  assert.throws(() => normalizeMicrosoftAds({ error: "Unavailable" }));
});

test("impression country is encoded explicitly and unsupported markets never query Microsoft", async (t) => {
  const urls: URL[] = [];
  t.mock.method(globalThis, "fetch", async (request: URL) => {
    urls.push(new URL(request));
    return Response.json({ value: [] });
  });
  assert.equal(supportsMicrosoftMarket("PK"), false);
  await searchMicrosoftAdLibrary("denim", "PK");
  assert.equal(urls.length, 0);
  await searchMicrosoftAdLibrary("silk & satin", "FR");
  await searchMicrosoftAdLibrary("denim", "ALL");
  assert.equal(urls[0].searchParams.get("countryCodes"), "66");
  assert.equal(urls[0].searchParams.get("searchText"), "silk & satin");
  assert.match(urls[0].searchParams.get("startDate")!, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(urls[1].searchParams.has("countryCodes"), false);
});
