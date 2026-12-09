import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { test } from "node:test";
import { importMerchantPage, merchantUrl, publicMerchantAddress, readMerchantResource } from "../src/lib/brands/merchant-import";
import { merchantProductMetadata } from "../src/lib/brands/merchant-page";

const page = new URL("https://shop.example.com/products/linen-shirt");
const html = `<!doctype html><html><head>
  <script type="application/ld+json">bad schema</script>
  <script type="application/ld+json">{"@graph":[{"@type":"Organization","name":"Store"},
    {"@type":["Thing","Product"],"name":"Linen shirt","image":[{"@type":"ImageObject","contentUrl":"/images/shirt.webp"}]}]}</script>
  <meta property="og:title" content="Store">
</head></html>`;

test("reads merchant Product JSON-LD and resolves its photo against the final storefront URL", async () => {
  const requests: string[] = [];
  const imported = await importMerchantPage(page.href, async (url, kind) => {
    requests.push(kind + " " + url.href);
    return { bytes: Buffer.from(kind === "page" ? html : "fixture-image"), url };
  });
  assert.deepEqual(requests, ["page " + page.href, "image https://shop.example.com/images/shirt.webp"]);
  assert.equal(imported.name, "Linen shirt");
  assert.equal(imported.bytes.toString(), "fixture-image");
});

test("reads product Open Graph metadata with arbitrary attribute order and decoded HTML entities", () => {
  const og = `<meta content='Shirt &amp; tie' property='og:title'><meta property='og:image' content='//cdn.example.com/item.jpg'><meta property='og:type' content='product'>`;
  assert.deepEqual(merchantProductMetadata(og, page), { name: "Shirt & tie", image: new URL("https://cdn.example.com/item.jpg") });
  assert.equal(merchantProductMetadata(og.replace("content='product'", "content='website'"), new URL("https://shop.example.com/")), null);
  assert.equal(merchantProductMetadata("<title>Shirt without image</title>", page), null);
});

test("requests only public HTTPS domain URLs and public IPv4 destinations", () => {
  for (const url of ["http://shop.example.com/a", "https://editor@shop.example.com/a", "https://127.0.0.1/a",
    "https://[::1]/a", "https://x.local/a", "https://shop.example.com:444/a", "data:text/plain,unused"])
    assert.throws(() => merchantUrl(url));
  for (const ip of ["127.0.0.1", "10.0.0.1", "172.16.1.1", "192.168.1.1", "100.64.0.1", "169.254.1.1",
    "168.63.129.16", "198.18.0.1", "224.0.0.1", "0.0.0.0", "::1"]) assert.equal(publicMerchantAddress(ip), false);
  assert.equal(publicMerchantAddress("93.184.216.34"), true);
});

function fixtureResponse(statusCode: number, headers: IncomingMessage["headers"], chunks: Buffer[] = []): IncomingMessage {
  return Object.assign(Readable.from(chunks), { statusCode, headers }) as IncomingMessage;
}

test("checks each redirect's resolved addresses before opening a connection", async () => {
  const connected: string[] = [];
  const transport = {
    resolveHost: async (host: string) => host === page.hostname ? ["93.184.216.34"] : ["93.184.216.34", "10.0.0.1"],
    connect: async (url: URL, address: string) => {
      connected.push(url.hostname + " " + address);
      return fixtureResponse(302, { location: "https://second.example.com/product" });
    },
  };
  await assert.rejects(readMerchantResource(page, "page", new AbortController().signal, transport), /unavailable/);
  assert.deepEqual(connected, [page.hostname + " 93.184.216.34"]);
});

test("limits streamed and declared body sizes, skips untrusted media, and bounds redirects", async () => {
  const read = (respond: () => IncomingMessage) => readMerchantResource(page, "page", new AbortController().signal, {
    resolveHost: async () => ["93.184.216.34"], connect: async () => respond(),
  });
  await assert.rejects(read(() => fixtureResponse(200, { "content-type": "text/html", "content-length": "3145728" })), /too large/);
  await assert.rejects(read(() => fixtureResponse(200, { "content-type": "text/html" }, [Buffer.alloc(2_097_153)])), /too large/);
  await assert.rejects(read(() => fixtureResponse(200, { "content-type": "image/svg+xml" })), /readable product/);
  await assert.rejects(read(() => fixtureResponse(301, { location: page.href })), /too many/);
  const result = await read(() => fixtureResponse(200, { "content-type": "text/html; charset=utf-8" }, [Buffer.from(html)]));
  assert.equal(result.bytes.toString(), html);
});
