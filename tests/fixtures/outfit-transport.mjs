// Only loaded by the loopback test app. Fake every external request, including the Stripe Node SDK.
import https from "node:https";
import { Writable, Readable } from "node:stream";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
const photo = await sharp("public/editorial/holiday-party.webp")
  .jpeg()
  .toBuffer();
const original = globalThis.fetch.bind(globalThis);
let attempts = 0;
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input.url ?? input);
  if (url.hostname === "127.0.0.1") return original(input, options);
  if (url.hostname === "api.dataforseo.com") {
    const id = "12181325-1535-0066-0000-112233aabbcc";
    const task = url.pathname.endsWith("/task_post")
      ? { status_code: 20100, id }
      : {
          status_code: 20000,
          id,
          result: [
            {
              items: [
                {
                  title: "Green silk dress",
                  url: "https://catalog.fixture.com/dress",
                  currency: "USD",
                  price: 58,
                  seller: "Fixture store",
                },
              ],
            },
          ],
        };
    return Response.json({ status_code: 20000, tasks: [task] });
  }
  if (url.hostname === "catalog.fixture.com") {
    if (url.pathname === "/looks")
      return Response.json(
        ["Olive satin midi", "Blue silk dress", "Green wrap dress"].map(
          (name, i) => ({
            name,
            kind: "Dress",
            currency: "USD",
            cents: 5900 - i * 100,
            shipping: 100,
            size: "M",
            merchant: "Fixture store",
            inStock: true,
            occasions: ["*"],
            url: url.origin + "/dress" + i,
            image: url.origin + "/photo" + i + ".jpg",
            fitting: "one-pieces",
            checked: new Date().toISOString(),
          }),
        ),
      );
    return new Response(photo, { headers: { "Content-Type": "image/jpeg" } });
  }
  if (url.hostname === "generativelanguage.googleapis.com") {
    return Response.json({
      candidates: [
        {
          content: {
            role: "model",
            parts: [
              {
                text: JSON.stringify({
                  pieces: [
                    { kind: "Dress", name: "Velvet dress", estimatedUSD: 60 },
                  ],
                }),
              },
            ],
          },
        },
      ],
    });
  }
  if (url.hostname === "queue.fal.run") {
    if (options.method === "POST") {
      if (new Headers(options.headers).get("X-Fal-Store-IO") !== "0")
        throw Error("No photo retention allowed");
      return Response.json({
        request_id: ++attempts === 1 ? "failure" : randomUUID(),
      });
    }
    if (url.pathname.endsWith("/status")) {
      const request_id = url.pathname.split("/").at(-2);
      return Response.json({
        request_id,
        status: "COMPLETED",
        error: request_id === "failure" ? "fixture failure" : undefined,
      });
    }
    return Response.json({
      images: [{ url: "data:image/jpeg;base64," + photo.toString("base64") }],
    });
  }
  throw new Error("Unexpected request outside test app");
};
https.request = (options) => {
  if (
    options.host !== "api.stripe.com" ||
    !options.path.startsWith("/v1/checkout/sessions")
  )
    throw Error("Unexpected payment request");
  let body = "";
  const request = new Writable({
    write(chunk, encoding, cb) {
      body += chunk;
      cb();
    },
    final(cb) {
      const fields = new URLSearchParams(body);
      const valid =
        options.method === "GET" ||
        (fields.get("mode") === "payment" &&
          fields.get("line_items[0][price_data][unit_amount]") === "700" &&
          fields.get("metadata[app]") === "wearbrief_look_pass");
      const response = Readable.from([
        Buffer.from(
          JSON.stringify({
            id: "cs_fixture",
            url: "https://checkout.stripe.com/offline",
            status: "open",
          }),
        ),
      ]);
      response.headers = { "content-type": "application/json" };
      response.statusCode = valid ? 200 : 400;
      request.emit("response", response);
      cb();
    },
  });
  request.setTimeout = () => request;
  return request;
};
