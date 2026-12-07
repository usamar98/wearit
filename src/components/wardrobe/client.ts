export class FetchProblem extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function requestJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new FetchProblem(
      data.error?.message ||
        (typeof data.error === "string" ? data.error : null) ||
        "WearBrief could not finish this request. Please try again.",
      response.status,
    );
  return data as T;
}
export const postJson = <T>(url: string, data: unknown) =>
  requestJson<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";
export async function preparePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 16_000_000
  )
    throw new Error("Choose a JPEG, PNG or WebP under 16 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 25_000_000)
      throw new Error("Choose a photo under 25 megapixels.");
    const factor = Math.min(1, 1600 / bitmap.width, 2000 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * factor));
    canvas.height = Math.max(1, Math.round(bitmap.height * factor));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser could not read the photo.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Could not prepare this photo.")),
        "image/jpeg",
        0.86,
      ),
    );
  } finally {
    bitmap.close();
  }
}
