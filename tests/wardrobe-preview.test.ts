import assert from "node:assert/strict";
import { test } from "node:test";
import { snapshotPreview } from "../src/lib/wardrobe/preview";
import { supportedThumbnail } from "../src/lib/wardrobe/thumbnail";

test("share previews carry a snapshot title and only its approved, revocation-checked image URL", () => {
  const metadata = snapshotPreview("validToken", "look", {
    kind: "look",
    looks: [{ name: "Holiday dinner", resultId: "private-result-id" }],
  });
  assert.equal(metadata.openGraph?.title, "Holiday dinner");
  assert.deepEqual(metadata.openGraph?.images, [
    {
      url: "/api/shares/validToken/image/0",
      alt: "Shared fitting for Holiday dinner",
    },
  ]);
  assert.equal(metadata.referrer, "no-referrer");
  assert.deepEqual(metadata.robots, { index: false, follow: false });
  assert.doesNotMatch(
    JSON.stringify(metadata),
    /private-result-id|storage\/v1|api\/try-on/,
  );
  const poll = snapshotPreview("pollToken", "poll", {
    kind: "poll",
    looks: [
      { name: "Silk dress", resultId: "a" },
      { name: "Velvet suit", resultId: "b" },
    ],
  });
  assert.equal(poll.openGraph?.title, "Vote on Silk dress or Velvet suit");
  assert.deepEqual(poll.openGraph?.images, [
    {
      url: "/api/shares/pollToken/image/0",
      alt: "Shared fitting for Silk dress",
    },
  ]);
});
test("revoked links, wrong routes and product-only shares expose no fitting photo", () => {
  const privateSnapshot = {
    kind: "look" as const,
    looks: [{ name: "Private name", resultId: "private-result-id" }],
  };
  for (const metadata of [
    snapshotPreview("revoked", "look", null),
    snapshotPreview("wrong-kind", "poll", privateSnapshot),
  ]) {
    assert.deepEqual(metadata.openGraph?.images, []);
    assert.deepEqual(metadata.twitter?.images, []);
    assert.doesNotMatch(
      JSON.stringify(metadata),
      /Private name|private-result-id|api\/shares/,
    );
  }
  const onlyProducts = snapshotPreview("productOnly", "look", {
    kind: "look",
    looks: [{ name: "Winter edit", resultId: null }],
  });
  assert.equal(onlyProducts.openGraph?.title, "Winter edit");
  assert.deepEqual(onlyProducts.openGraph?.images, []);
});
test("documented shopping provider CDN paths permit image import while other provider routes stay unavailable", () => {
  assert.ok(
    supportedThumbnail(
      "https://api.dataforseo.com/cdn/i/12031750-1535-0179-0000-e6129c1768e8:0",
    ),
  );
  assert.ok(
    supportedThumbnail(
      "https://serpapi.com/searches/65cde9ce2c2c2a1e775313c6/images/123abc.webp",
    ),
  );
  assert.equal(
    supportedThumbnail("https://api.dataforseo.com/v3/merchant/google"),
    false,
  );
  assert.equal(supportedThumbnail("https://serpapi.com/search.json"), false);
});
