import sharp from "sharp";
import type { CampaignDeskChoices } from "./campaign-desk-options";

const sizes = {
  "9:16": [1080, 1920], "16:9": [1920, 1080], "4:5": [1080, 1350], "1:1": [1080, 1080],
} as const;

// H3 follows the first frame's canvas. Keep all of the approved garment in view.
export async function miniMaxStartingFrame(bytes: Buffer, ratio: CampaignDeskChoices["ratio"]) {
  const [width, height] = sizes[ratio];
  const frame = await sharp(bytes, { limitInputPixels: 24_000_000, failOn: "error" })
    .rotate()
    .resize(width, height, { fit: "contain", background: "#efede9" })
    .flatten({ background: "#efede9" })
    .jpeg({ quality: 90 })
    .toBuffer();
  return "data:image/jpeg;base64," + frame.toString("base64");
}
