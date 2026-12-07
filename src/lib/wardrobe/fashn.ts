import type { FittingResult } from "./fal";
import { decodeResult } from "./rules";

// Drain jobs accepted by the direct FASHN API before the fal migration.
export async function readFitting(
  apiKey: string,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<FittingResult> {
  try {
    const response = await fetcher(
      "https://api.fashn.ai/v1/status/" + encodeURIComponent(id),
      {
        headers: { Authorization: "Bearer " + apiKey },
        redirect: "error",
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
