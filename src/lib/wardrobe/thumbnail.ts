import sharp from "sharp";
import { imageMagic, safeLink } from "./rules";

const defaultHosts = [
  "encrypted-tbn0.gstatic.com",
  "encrypted-tbn1.gstatic.com",
  "encrypted-tbn2.gstatic.com",
  "encrypted-tbn3.gstatic.com",
];
const maxBytes = 4_000_000;

export function supportedThumbnail(url: string, extraHosts = "") {
  const href = safeLink(url);
  if (!href) return false;
  const parsed = new URL(href);
  if (parsed.hostname === "api.dataforseo.com") {
    return /^\/cdn\/i\/[\da-f-]+:\d+$/i.test(parsed.pathname);
  }
  if (parsed.hostname === "serpapi.com") {
    return /^\/searches\/[\da-f]+\/images\/[\da-f]+\.(?:webp|png|jpe?g)$/i.test(
      parsed.pathname,
    );
  }
  const hosts = new Set([
    ...defaultHosts,
    ...extraHosts
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  ]);
  return hosts.has(parsed.hostname);
}

export async function thumbnailData(
  url: string,
  extraHosts: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  if (!supportedThumbnail(url, extraHosts)) return null;
  try {
    const response = await fetcher(url, {
      redirect: "error",
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (
      !response.ok ||
      !response.body ||
      Number(response.headers.get("content-length")) > maxBytes
    )
      return null;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(part.value);
    }
    const image = Buffer.concat(chunks);
    if (!imageMagic(image)) return null;
    const safe = await sharp(image, {
      limitInputPixels: 25_000_000,
      failOn: "error",
    })
      .rotate()
      .resize({
        width: 1600,
        height: 2000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 86 })
      .toBuffer();
    return "data:image/jpeg;base64," + safe.toString("base64");
  } catch {
    return null;
  }
}
