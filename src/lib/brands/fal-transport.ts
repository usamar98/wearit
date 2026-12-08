import { createFalClient } from "@fal-ai/client";
import sharp from "sharp";
import { z } from "zod";
import { hasMp4Brand, inspectStudioVideo } from "./video-media";
import type { ImageUtility } from "./fal-contract";
import type { UtilitySource } from "./image-utility";

const mediaFile = z.object({ url: z.url() });
const imageResult = z.object({ images: z.array(mediaFile).length(1) });
const videoResult = z.object({ video: mediaFile });
const singleImage = z.object({image:mediaFile});
export function outputLocation(data: unknown, video: boolean, utility?: ImageUtility) {
  const raw = video
    ? videoResult.parse(data).video.url
    : utility ? singleImage.parse(data).image.url : imageResult.parse(data).images[0].url;
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !(url.hostname === "fal.media" || url.hostname.endsWith(".fal.media") ||
      (video && url.hostname === "storage.googleapis.com" && url.pathname.startsWith("/falserverless/")))
  ) {
    throw new Error("Unrecognized output host.");
  }
  return url;
}

// The SDK's queue has its own retry and backup-domain policies. Scope this
// transport to one reservation so even a lost response cannot replay a POST.
export function singleSubmissionFetch(transport: typeof fetch): typeof fetch {
  let sent = false;
  return async (url, init) => {
    if (init?.method?.toUpperCase() === "POST") {
      if (sent) throw new Error("A submission already used this reservation.");
      sent = true;
    }
    const response = await transport(url, { ...init, redirect: "error" });
    if (
      init?.method?.toUpperCase() === "POST" &&
      [401, 403].includes(response.status)
    ) {
      await response.body?.cancel();
      throw new FalSubmissionDenied();
    }
    return response;
  };
}
export class FalSubmissionDenied extends Error {
  constructor() {
    super("The queue rejected the submission credentials.");
  }
}
export function queueClient(key: string, transport = fetch) {
  return createFalClient({
    credentials: key,
    retry: { maxRetries: 0 },
    fetch: singleSubmissionFetch(transport),
  }).queue;
}
export function acceptedId(value: unknown): string {
  return z
    .string()
    .regex(/^[a-zA-Z0-9_-]{8,128}$/)
    .parse(value);
}

export async function importFalMedia(
  data: unknown,
  video: boolean,
  transport: typeof fetch = fetch,
  utility?: {key:ImageUtility;source:UtilitySource},
) {
  const location = outputLocation(data, video, utility?.key);
  const limit = (video ? 48 : 12) * 1024 * 1024;
  const response = await transport(location, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (
    !response.ok ||
    !response.body ||
    Number(response.headers.get("content-length") ?? 0) > limit
  ) {
    await response.body?.cancel();
    throw new Error("Provider file unavailable or oversized.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.length;
    if (length > limit) {
      await reader.cancel();
      throw new Error("Provider file exceeds limit.");
    }
    chunks.push(chunk.value);
  }
  const bytes = Buffer.concat(chunks, length);
  if (video) {
    if (!hasMp4Brand(bytes)) {
      throw new Error("Unexpected video format.");
    }
    // Keep existing provider videos available even when they have a fragmented timeline.
    // Their length must still be verified before a duration-billed editing operation.
    let videoInfo;
    try { videoInfo = inspectStudioVideo(bytes); } catch { videoInfo = undefined; }
    return { bytes, mime: "video/mp4", extension: "mp4", videoInfo };
  }
  const image = sharp(bytes, {
    limitInputPixels: utility ? 4_000_000 : 20_000_000,
    failOn: "warning",
  });
  const info = await image.metadata();
  if (!info.format || !["jpeg", "png", "webp"].includes(info.format))
    throw new Error("Unexpected image format.");
  if (utility) {
    if ((info.pages ?? 1)!==1 || !utility.source?.width || !utility.source.height) throw new Error("Unverified utility dimensions.");
    const {width,height}=info.autoOrient;
    if (utility.key==="image-upscale" && (width!==utility.source.width*2 || height!==utility.source.height*2))
      throw new Error("Incorrect upscale output size.");
    if (utility.key==="background-remove") {
      if(info.format!=="png" || !info.hasAlpha) throw new Error("Expected a transparent cutout PNG.");
      const alpha=await image.clone().ensureAlpha().extractChannel("alpha").raw().toBuffer();
      if (!alpha.some(v=>v<255) || !alpha.some(v=>v>0)) throw new Error("Cutout is empty or has no transparent background.");
      const png=await image.rotate().png().toBuffer();
      if(png.length>limit) throw new Error("Cutout is too large.");
      return {bytes:png,mime:"image/png",extension:"png"};
    }
  }
  return {
    bytes: await image.rotate().jpeg({ quality: 95 }).toBuffer(),
    mime: "image/jpeg",
    extension: "jpg",
  };
}
