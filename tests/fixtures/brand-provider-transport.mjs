// Loaded only by the isolated Next test process. Only loopback traffic can leave this process.
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const original = globalThis.fetch.bind(globalThis);
const accepted = new Map();
let sequence = 0;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = (
    init?.method ||
    (input instanceof Request && input.method) ||
    "GET"
  ).toUpperCase();
  if (
    url.hostname === "127.0.0.1" ||
    url.hostname === "localhost" ||
    url.hostname === "[::1]"
  )
    return original(input, init);
  if (url.hostname === "queue.fal.run") {
    if (method === "POST") {
      const payload = JSON.parse(
        init?.body ||
          (input instanceof Request ? await input.clone().text() : "{}"),
      );
      if (payload.prompt?.includes("Fixture denied credentials"))
        return Response.json({ detail: "Fixture denied" }, { status: 401 });
      if (payload.prompt?.includes("Fixture lost acknowledgement"))
        throw new Error("Fixture connection closed after submission");
      const video = ["/image-to-video", "/reference-to-video", "/motion-control", "/upscale/video"].some(suffix => url.pathname.endsWith(suffix));
      const photo = ["/nano-banana/edit", "/nano-banana-2", "/nano-banana-2/edit", "/image-editing/reframe"].some(suffix => url.pathname.endsWith(suffix));
      if (!video && !photo)
        throw new Error("Unexpected fixture model");
      const id = "fixture-" + randomUUID();
      accepted.set(id, video);
      return Response.json({ status: "IN_QUEUE", request_id: id });
    }
    const id = url.pathname.split("/requests/")[1]?.split("/")[0];
    if (!accepted.has(id)) return Response.json({}, { status: 404 });
    if (url.pathname.endsWith("/status"))
      return Response.json({ status: "COMPLETED", request_id: id });
    const video = accepted.get(id);
    return Response.json(
      video
        ? { video: { url: "https://fal.media/fixture/clip.mp4" } }
        : { images: [{ url: "https://fal.media/fixture/product.webp" }] },
      { headers: { "x-fal-request-id": id } },
    );
  }
  if (url.hostname === "fal.media") {
    const film = url.pathname === "/fixture/clip.mp4";
    return new Response(
      await readFile(
        film
          ? "tests/fixtures/brand-sample.mp4"
          : "public/editorial/holiday-party.webp",
      ),
      { headers: { "content-type": film ? "video/mp4" : "image/webp" } },
    );
  }
  if (
    url.hostname === "api.scrapecreators.com" &&
    url.pathname === "/v1/facebook/adLibrary/search/ads"
  ) {
    const keyword = url.searchParams.get("query")?.trim();
    if (
      !keyword ||
      url.searchParams.get("country") !== "GB" ||
      url.searchParams.get("media_type") !== "IMAGE"
    )
      return Response.json(
        { success: false, credits_charged: 0 },
        { status: 400 },
      );
    const id = url.searchParams.has("cursor") ? "98202" : "98201";
    return Response.json({
      success: true,
      credits_charged: 1,
      searchResults: [
        {
          ad_archive_id: id,
          page_id: "803",
          page_name: "Test textile house",
          is_active: true,
          snapshot: {
            body: { text: `${keyword}. Discover the collection.` },
            display_format: "IMAGE",
            cta_text: "Shop now",
          },
        },
      ],
      cursor: ++sequence === 1 ? "next-observation" : null,
    });
  }
  throw new Error(
    "Test transport blocked an external request to " + url.hostname,
  );
};
