import test from "node:test";
import assert from "node:assert/strict";
import { normalizePublicAds, searchSocialAds } from "../src/lib/brands/public-ad-provider";

const image = "https://scontent.cdg1-1.fna.fbcdn.net/fashion.jpg?sig=abc";
const video = "https://library.tiktok.com/api/v1/cdn/fashion";
const poster = "https://p16-common-sign.tiktokcdn.com/fashion.jpeg";

test("public creative normalization preserves source-hosted media, carousel assets and missing previews", () => {
  const meta = normalizePublicAds("meta", { success: true, searchResults: [
    { ad_archive_id: "1", page_name: "Example label", snapshot: { page_profile_picture_url: image, images: [{ original_image_url: "https://fbcdn.net.untrusted.test/file" }] } },
    { ad_archive_id: "2", snapshot: { cards: [{ original_image_url: image }], body: { text: "An evening dress." } } },
    { ad_archive_id: "3", snapshot: { videos: [{ video_hd_url: "https://video.xx.fbcdn.net/clip.mp4", video_preview_image_url: image }] } },
    { ad_archive_id: "4", is_active: false, snapshot: {} },
    { ad_archive_id: "2", snapshot: {} },
    {},
  ] });
  assert.deepEqual(meta.map(ad => ad.id), ["2", "3", "1"]);
  assert.deepEqual(meta[0].media, { kind: "image", url: image });
  assert.equal(meta[0].copy, "An evening dress.");
  assert.equal(meta[1].media?.kind, "video");
  assert.equal(meta[1].media?.poster, image);
  assert.equal(meta[2].media, null);
  assert.equal(meta[2].source, "https://www.facebook.com/ads/library/?id=1");
  const tt = normalizePublicAds("tiktok", { success: true, ads: [
    { id: "12", name: "Sportswear", videos: [{ video_url: video, cover_img: poster }] },
    { id: "13", videos: [{ video_url: "https://library.tiktok.com/redirect", cover_img: poster }] },
    { id: "14", image_urls: [poster] },
  ] });
  assert.deepEqual(tt[0].media, { kind: "video", url: video, poster });
  assert.deepEqual(tt[1].media, { kind: "image", url: poster });
  assert.deepEqual(tt[2].media, { kind: "image", url: poster });
  assert.throws(() => normalizePublicAds("meta", { error: "source offline" }));
});

test("public platform search sends country and literal keyword to the correct library", async t => {
  const seen: URL[] = [];
  t.mock.method(globalThis, "fetch", async (target: URL, init: RequestInit) => {
    seen.push(target);
    assert.equal(new Headers(init.headers).get("x-api-key"), "public-fixture");
    assert.equal(init.redirect, "error");
    return Response.json({ success: true, ads: [], searchResults: [] });
  });
  await searchSocialAds("meta", "silk & satin", "PK", "public-fixture");
  await searchSocialAds("tiktok", "silk & satin", "DE", "public-fixture");
  assert.equal(seen[0].searchParams.get("country"), "PK");
  assert.equal(seen[0].searchParams.get("query"), "silk & satin");
  assert.equal(seen[0].searchParams.get("status"), "ACTIVE");
  assert.equal(seen[1].searchParams.get("keyword_only"), "true");
  assert.equal(seen[1].searchParams.get("region"), "de");
});

async function post(data: unknown, extras: Record<string, string> = {}) {
  const { POST } = await import("../src/app/api/adradar/search/route");
  return POST(new Request("http://localhost/api/adradar/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://localhost", ...extras },
    body: JSON.stringify(data),
  }));
}

test("public search validates input before contacting providers and coalesces matching requests", async t => {
  const saved = process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY;
  t.after(() => {
    if (saved === undefined) delete process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY;
    else process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY = saved;
  });
  process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY = "public-fixture";
  let paidCalls = 0;
  t.mock.method(globalThis, "fetch", async (input: URL) => {
    if (new URL(input).hostname !== "api.scrapecreators.com") throw new Error("Other source temporarily unavailable");
    paidCalls++;
    return Response.json({ success: true, searchResults: [{ ad_archive_id: "7", snapshot: { images: [{ original_image_url: image }] } }] });
  });
  assert.equal((await post({ query: "  ", country: "US" })).status, 400);
  assert.equal((await post({ query: "dress", country: "invalid" })).status, 400);
  assert.equal((await post({ query: "dress", country: "US" }, { Origin: "https://other.test" })).status, 403);
  assert.equal((await post({ query: "dress", country: "US" }, { "Content-Type": "text/plain" })).status, 415);
  assert.equal(paidCalls, 0);
  const query = { query: "adapter-account-fixture", country: "PK" };
  const responses = await Promise.all([post(query), post(query), post(query)]);
  assert.equal(paidCalls, 1);
  for (const response of responses) {
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.coverage, "live");
    assert.equal(data.ads[0].media.url, image);
    assert.ok(!JSON.stringify(data).includes("public-fixture"));
  }
});

test("public search cannot spend a merchant's key and an upstream outage stays distinct from zero matches", async t => {
  const previousPublic = process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY;
  const previousPrivate = process.env.SCRAPECREATORS_API_KEY;
  t.after(() => {
    for (const [name, value] of Object.entries({ ADRADAR_PUBLIC_SCRAPECREATORS_KEY: previousPublic, SCRAPECREATORS_API_KEY: previousPrivate })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY = process.env.SCRAPECREATORS_API_KEY = "merchant-fixture";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ error: "private provider details" }, { status: 500 });
  });
  const search = { query: "no-record-for-test-45d9", country: "PK" };
  const idle = await post(search);
  assert.equal(idle.status, 200);
  assert.deepEqual(await idle.json(), { ads: [], coverage: "archive", unavailableSources: [] });
  assert.equal(calls, 0);
  process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY = "separate-prepaid-fixture";
  const outage = await post(search);
  assert.equal(outage.status, 503);
  assert.equal(calls, 1);
  assert.ok(!(await outage.text()).includes("private provider details"));
});

test("one unavailable social library does not discard another library's inline video", async t => {
  const previous = process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY;
    else process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY = previous;
  });
  process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY = "dedicated-fixture";
  t.mock.method(globalThis, "fetch", async (input: URL) => {
    const url = new URL(input);
    if (url.hostname !== "api.scrapecreators.com") return Response.json({ value: [] });
    if (url.pathname.includes("facebook")) return new Response(null, { status: 503 });
    return Response.json({ success: true, ads: [{ id: "44", name: "Fixture", videos: [{ video_url: video, cover_img: poster }] }] });
  });
  const response = await post({ query: "no-record-for-test-multiple-sources", country: "DE" });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.unavailableSources, ["Meta Ad Library"]);
  assert.deepEqual(data.ads[0].media, { kind: "video", url: video, poster });
});
