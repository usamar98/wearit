// Only the isolated integration-test Next process loads these two storefront responses.
import { Resolver } from "node:dns/promises";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { Readable } from "node:stream";

const host = "store.fixture.com";
const ip = "93.184.216.34";
Resolver.prototype.resolve4 = async hostname => {
  if (hostname !== host) throw new Error("Unexpected fixture storefront");
  return [ip];
};
https.get = (options, callback) => {
  if (options.hostname !== ip || options.servername !== host || options.headers.Host !== host) {
    throw new Error("Only the pinned fixture storefront is available");
  }
  const records = {
    "/products/ivory-blazer": ["text/html", Buffer.from('<meta property="og:type" content="product"><meta property="og:title" content="Ivory blazer"><meta property="og:image" content="/blazer.webp">')],
    "/blazer.webp": ["image/webp", readFileSync("public/home-studio/ivory-blazer-upload.webp")],
  };
  const record = records[options.path];
  const response = Object.assign(Readable.from(record ? [record[1]] : []), {
    statusCode: record ? 200 : 404, headers: { "content-type": record?.[0] || "text/plain" },
  });
  queueMicrotask(() => callback(response));
  return new EventEmitter();
};
syncBuiltinESMExports();
