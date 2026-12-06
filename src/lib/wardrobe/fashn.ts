import { z } from "zod";
import { category, decodeResult } from "./rules";

type GarmentCategory = z.infer<typeof category>;
type StartResponse =
  | { state: "accepted"; id: string }
  | { state: "declined" }
  | { state: "unconfirmed" };
type ResultResponse =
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
  garmentCategory: GarmentCategory;
  callback?: string;
  fetcher?: typeof fetch;
}): Promise<StartResponse> {
  const endpoint = new URL("https://api.fashn.ai/v1/run");
  if (callback) endpoint.searchParams.set("webhook_url", callback);
  try {
    const response = await fetcher(endpoint, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(22_000),
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model_name: "tryon-v1.6",
        inputs: {
          model_image: portrait,
          garment_image: garment,
          category: garmentCategory,
          mode: "balanced",
          garment_photo_type: "auto",
          moderation_level: "conservative",
          num_samples: 1,
          output_format: "jpeg",
          return_base64: true,
        },
      }),
    });
    if (!response.ok) {
      return {
        state:
          response.status >= 400 &&
          response.status < 500 &&
          response.status !== 408
            ? "declined"
            : "unconfirmed",
      };
    }
    const payload = z
      .object({ id: z.string().regex(/^[\w-]{1,128}$/) })
      .safeParse(await response.json());
    return payload.success
      ? { state: "accepted", id: payload.data.id }
      : { state: "unconfirmed" };
  } catch {
    return { state: "unconfirmed" };
  }
}

export async function readFitting(
  apiKey: string,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<ResultResponse> {
  try {
    const response = await fetcher(
      "https://api.fashn.ai/v1/status/" + encodeURIComponent(id),
      {
        headers: { Authorization: "Bearer " + apiKey },
        signal: AbortSignal.timeout(12_000),
        cache: "no-store",
      },
    );
    if (!response.ok) return { state: "delayed" };
    const status = await response.json();
    if (status.status === "failed") return { state: "failed" };
    if (["starting", "in_queue", "processing"].includes(status.status))
      return { state: "waiting" };
    if (status.status !== "completed") return { state: "delayed" };
    const image = decodeResult(status.output?.[0]);
    return image ? { state: "ready", image } : { state: "expired" };
  } catch {
    return { state: "delayed" };
  }
}
