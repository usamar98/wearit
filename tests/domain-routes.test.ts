import assert from "node:assert/strict";
import test from "node:test";
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import nextConfig from "../next.config";

function route(host: string, path: string) {
  return unstable_getResponseFromNextConfig({
    url: "https://" + host + path, headers: { host }, nextConfig,
  });
}

test("both previous hosts permanently redirect pages and discovery files to www", async () => {
  for (const host of ["wearbrief.com", "wearit-weld.vercel.app"]) {
    for (const path of ["/", "/guides?utm_source=launch", "/robots.txt", "/sitemap.xml"]) {
      const response = await route(host, path);
      assert.equal(response.status, 308);
      assert.equal(response.headers.get("location"), "https://www.wearbrief.com" + path);
    }
    for (const path of ["/auth/callback?code=abc", "/api/billing/webhook", "/api/brands/billing/webhook"]) {
      assert.equal((await route(host, path)).headers.get("location"), null);
    }
  }
  for (const host of ["www.wearbrief.com", "wearit-git-preview.vercel.app"]) {
    assert.equal((await route(host, "/guides")).headers.get("location"), null);
  }
});
