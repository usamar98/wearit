import assert from "node:assert/strict";
import test from "node:test";
import { campaignPlacementCsv, campaignReviewPage } from "../src/lib/brands/campaign-review";

test("offline review renders approved package paths and treats all merchant wording as text", () => {
  const file = { path: "carousel-2-Fabric/card-1.png", name: 'Cotton "weave"', caption: "<main>& collection" };
  const html = campaignReviewPage("London & Co", [file], ["<script>"], []);
  assert.ok(html.includes('src="carousel-2-Fabric/card-1.png"'));
  assert.ok(html.includes("London &amp; Co"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&lt;main&gt;&amp; collection"));
  assert.ok(!html.includes("<script>"));
  assert.throws(() => campaignReviewPage("Campaign", [{ ...file, path: "https://outside.example/item.png" }], [], []));
  assert.throws(() => campaignReviewPage("Campaign", [{ ...file, path: "../item.png" }], [], []));
});

test("placement manifest names the planned channels and actual exported canvas dimensions", () => {
  const csv = campaignPlacementCsv(["Instagram", "Facebook"], [
    { path: "image-ad/card-1.png", name: '=1+1, "campaign"', placement: "Portrait feed", width: 1080, height: 1350 },
  ]);
  assert.ok(csv.includes('"Instagram, Facebook","Portrait feed","1080","1350"'));
  assert.ok(csv.includes(`"'=1+1, ""campaign"""`));
});
