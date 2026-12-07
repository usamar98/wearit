import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import { verifyFalWebhook } from "../src/lib/wardrobe/fal-webhook";

test("fal callbacks verify the signature over the exact body, request and timestamp", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const body = Buffer.from('{"request_id":"fitting-21","status":"OK"}');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const digest = createHash("sha256").update(body).digest("hex");
  const message = Buffer.from(["fitting-21", "account", timestamp, digest].join("\n"));
  const headers = new Headers({
    "x-fal-webhook-request-id": "fitting-21",
    "x-fal-webhook-user-id": "account",
    "x-fal-webhook-timestamp": timestamp,
    "x-fal-webhook-signature": sign(null, message, privateKey).toString("hex"),
  });
  let lookups = 0;
  const fetchKeys: typeof fetch = async (url) => {
    assert.equal(String(url), "https://rest.fal.ai/.well-known/jwks.json");
    lookups++;
    return Response.json({ keys: [publicKey.export({ format: "jwk" })] });
  };
  assert.equal(await verifyFalWebhook(headers, body, fetchKeys), true);
  assert.equal(await verifyFalWebhook(headers, Buffer.from("{}"), fetchKeys), false);
  headers.set("x-fal-webhook-request-id", "different-request");
  assert.equal(await verifyFalWebhook(headers, body, fetchKeys), false);
  headers.set("x-fal-webhook-timestamp", String(Number(timestamp) - 600));
  assert.equal(await verifyFalWebhook(headers, body, fetchKeys), false);
  assert.equal(await verifyFalWebhook(new Headers(), body, fetchKeys), false);
  assert.equal(lookups, 3);
});
