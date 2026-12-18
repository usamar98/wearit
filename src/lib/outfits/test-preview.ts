import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PlatformError } from "../platform/server";
import { charge, getTestPass, type TestingState } from "./testing";

// Only these server-selected garments can use the packaged outfit artwork.
export async function sampleGarment(tile: number) {
  if (![0, 4, 8].includes(tile))
    throw new PlatformError(400, "Invalid sample.");
  const source = await readFile(
    path.join(process.cwd(), "public/editorial/look-pieces.webp"),
  );
  const image = sharp(source);
  const { width, height } = await image.metadata();
  const size = Math.floor(height / 4);
  const bytes = await image
    .extract({
      left: 0,
      top: size * (tile / 4),
      width: Math.floor(width / 4),
      height: size,
    })
    .jpeg({ quality: 95 })
    .toBuffer();
  return "data:image/jpeg;base64," + bytes.toString("base64");
}

export function claimTestPreview(
  state: TestingState,
  pass: string,
  id: string,
  garment: string,
  cost: number,
) {
  const test = getTestPass(state, pass);
  const now = Date.now();
  test.previews = test.previews.filter((job) => {
    const age = now - Date.parse(job.started_at);
    return (
      job.state !== "failed" &&
      !(job.state === "reserved" && age > 300_000) &&
      !(job.state === "waiting" && age > 3600_000)
    );
  });
  if (test.previews.length >= 2 || test.previews.some((job) => job.id === id))
    throw new PlatformError(
      409,
      "This preview is in use. Open a new test pass for two more previews.",
    );
  // Both the slot and the budget are claimed with the same conditional write.
  charge(state, "fitting", cost);
  test.previews.push({
    id,
    garment,
    started_at: new Date(now).toISOString(),
    state: "reserved",
    request_id: null,
  });
}
