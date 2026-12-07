import sharp from "sharp";
import { z } from "zod";
import { models } from "../brands/fal-registry";
import { category, decodeResult } from "./rules";

const model = models["garment-transfer"];
export const virtualFittingCostUsd = model.micros / 1_000_000;
const submitUrl = "https://queue.fal.run/" + model.endpoint;
// fal tracks all routes of an app under its owner/app queue.
const queueApp = model.endpoint.split("/").slice(0, 2).join("/");
const requestsUrl = "https://queue.fal.run/" + queueApp + "/requests/";
const requestId = z.string().regex(/^[\w-]{1,128}$/);
const inlineOutput = z.object({
  images: z.tuple([
    z.object({ url: z.string().startsWith("data:image/jpeg;base64,") }),
  ]),
});

type StartResponse =
  | { state: "accepted"; id: string }
  | { state: "declined" | "unconfirmed" };
export type FittingResult =
  | { state: "ready"; image: Buffer }
  | { state: "failed" | "expired" | "waiting" | "delayed" };

export async function submitFitting({
  apiKey,
  portrait,
  garment,
  garmentCategory,
  callback,
  fetcher = fetch,
}: {
  apiKey: string;
  portrait: string;
  garment: string;
  garmentCategory: z.infer<typeof category>;
  callback?: string;
  fetcher?: typeof fetch;
}): Promise<StartResponse> {
  const endpoint = new URL(submitUrl);
  if (callback) endpoint.searchParams.set("fal_webhook", callback);
  try {
    // A timeout may follow a successful enqueue. Send the paid POST only once.
    const response = await fetcher(endpoint, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(22_000),
      headers: {
        Authorization: "Key " + apiKey,
        "Content-Type": "application/json",
        "X-Fal-Store-IO": "0",
        "X-Fal-Object-Lifecycle-Preference": JSON.stringify({
          expiration_duration_seconds: 3600,
          initial_acl: { default: "hide", rules: [] },
        }),
      },
      body: JSON.stringify({
        model_image: portrait,
        garment_image: garment,
        category: garmentCategory,
        mode: "balanced",
        garment_photo_type: "auto",
        moderation_level: "conservative",
        enable_safety_checker: true,
        num_samples: 1,
        output_format: "jpeg",
        sync_mode: true,
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return {
        state:
          response.status >= 400 &&
          response.status < 500 &&
          response.status !== 408
            ? "declined"
            : "unconfirmed",
      };
    }
    const ack = z
      .object({ request_id: requestId })
      .safeParse(await response.json());
    return ack.success
      ? { state: "accepted", id: ack.data.request_id }
      : { state: "unconfirmed" };
  } catch {
    return { state: "unconfirmed" };
  }
}

async function readPrivateOutput(response: Response): Promise<Buffer | null> {
  // The JSON contains a single base64 JPEG. Limit even chunked responses before parsing.
  const limit = 10_100_000;
  if (
    !response.body ||
    Number(response.headers.get("Content-Length")) > limit
  ) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    const output = inlineOutput.parse(
      JSON.parse(Buffer.concat(chunks, size).toString("utf8")),
    );
    const bytes = decodeResult(output.images[0].url);
    if (!bytes) return null;
    return await sharp(bytes, { limitInputPixels: 20_000_000, failOn: "warning" })
      .rotate()
      .jpeg({ quality: 95 })
      .toBuffer();
  } catch {
    return null;
  }
}

export async function readFitting(
  apiKey: string,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<FittingResult> {
  if (!apiKey || !requestId.safeParse(id).success) return { state: "delayed" };
  const resultUrl = requestsUrl + encodeURIComponent(id);
  const get = (url: string) =>
    fetcher(url, {
      headers: { Authorization: "Key " + apiKey },
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  try {
    const response = await get(resultUrl + "/status");
    if (!response.ok) {
      await response.body?.cancel();
      return {
        state: [404, 410].includes(response.status) ? "expired" : "delayed",
      };
    }
    const status = await response.json();
    if (status.request_id !== id) return { state: "delayed" };
    if (status.status === "IN_QUEUE" || status.status === "IN_PROGRESS")
      return { state: "waiting" };
    if (status.status !== "COMPLETED") return { state: "delayed" };
    if (status.error || status.error_type) return { state: "failed" };

    const result = await get(resultUrl);
    if (result.status === 202 || !result.ok) {
      await result.body?.cancel();
      if (result.status === 202) return { state: "waiting" };
      if ([404, 410].includes(result.status)) return { state: "expired" };
      if (result.status === 422) return { state: "failed" };
      return { state: "delayed" };
    }
    const image = await readPrivateOutput(result);
    return image ? { state: "ready", image } : { state: "failed" };
  } catch {
    return { state: "delayed" };
  }
}
