import type { SearchResult } from "@/lib/shopping/types";
import { trackGrowth } from "@/lib/growth/client";
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryWithNewKey = false,
  ) {
    super(message);
  }
}
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new ApiError(
      (typeof data?.error === "string" ? data.error : data?.error?.message) ||
        "The request could not be completed. Try again later.",
      response.status,
      data?.retryWithNewKey === true,
    );
  return data as T;
}
export async function waitForSearch(
  first: SearchResult,
  update?: (s: string) => void,
): Promise<SearchResult> {
  let result = first;
  for (let i = 0; i < 32 && result.status === "pending"; i++) {
    update?.(
      "Google Shopping is gathering matches. You can reopen this search from your history.",
    );
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(12000, 4000 + i * 800)),
    );
    result = await request<SearchResult>("/api/shopping?id=" + first.id);
  }
  if (result.status === "pending")
    throw new ApiError(
      "This search is still running. Reopen it from search history in a few minutes.",
      202,
    );
  if (result.status === "done") trackGrowth("search_completed", result.id);
  return result;
}
export async function search(
  form: FormData,
  update?: (s: string) => void,
  onStart?: (id: string) => void,
) {
  if (!form.has("key")) form.set("key", crypto.randomUUID());
  const started = await request<SearchResult>("/api/shopping", {
    method: "POST",
    body: form,
  });
  trackGrowth("search_started", started.id);
  onStart?.(started.id);
  return waitForSearch(started, update);
}
export type Crop = "all" | "top" | "center" | "bottom";
export type ImageRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export async function compactImage(
  file: File,
  crop: Crop | ImageRegion = "all",
) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw new Error("Choose a JPEG, PNG or WebP under 10 MB.");
  const bmp = await createImageBitmap(file);
  try {
    if (bmp.width * bmp.height > 24_000_000)
      throw new Error("Choose an image under 24 megapixels.");
    const region = typeof crop === "object" ? crop : null;
    const sourceWidth = region
      ? Math.max(1, Math.min(bmp.width, Math.round(region.width * bmp.width)))
      : bmp.width;
    const sourceHeight = region
      ? Math.max(
          1,
          Math.min(bmp.height, Math.round(region.height * bmp.height)),
        )
      : crop === "all"
        ? bmp.height
        : Math.ceil(bmp.height * 0.58);
    const left = region
      ? Math.max(
          0,
          Math.min(bmp.width - sourceWidth, Math.round(region.x * bmp.width)),
        )
      : 0;
    const offset = region
      ? Math.max(
          0,
          Math.min(
            bmp.height - sourceHeight,
            Math.round(region.y * bmp.height),
          ),
        )
      : crop === "bottom"
        ? bmp.height - sourceHeight
        : crop === "center"
          ? Math.floor((bmp.height - sourceHeight) / 2)
          : 0;
    const ratio = Math.min(1, 1280 / Math.max(sourceWidth, sourceHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sourceWidth * ratio));
    canvas.height = Math.max(1, Math.round(sourceHeight * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Cannot read this image.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      bmp,
      left,
      offset,
      sourceWidth,
      sourceHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob(
        (b) => (b ? res(b) : rej(new Error("Cannot encode this image."))),
        "image/jpeg",
        0.86,
      ),
    );
    return new File([blob], "inspiration.jpg", { type: "image/jpeg" });
  } finally {
    bmp.close();
  }
}
