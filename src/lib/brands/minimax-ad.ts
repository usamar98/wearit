export const miniMaxEndpoint = "minimax/h3-max/image-to-video";
export const miniMaxComposeEndpoint = "fal-ai/ffmpeg-api/compose";
export const miniMaxMinSeconds = 5;
export const miniMaxMaxSeconds = 30;
export const miniMaxNativeMaxSeconds = 15;
export const miniMaxPromptMaxLength = 900;

const microsPerGeneratedSecond = 160_000;
const microsPerComposedSecond = 200;

export function planMiniMaxAd(durationSeconds: number) {
  if (!Number.isInteger(durationSeconds) || durationSeconds < miniMaxMinSeconds || durationSeconds > miniMaxMaxSeconds)
    throw new Error("Choose a whole number of seconds from 5 to 30.");
  const shotSeconds = durationSeconds <= miniMaxNativeMaxSeconds ? [durationSeconds]
    : [Math.ceil(durationSeconds / 2), Math.floor(durationSeconds / 2)];
  const expectedMicros = durationSeconds * (microsPerGeneratedSecond + microsPerComposedSecond);
  // fal bills generated seconds. H3 can return about 0.7 s beyond each requested take.
  const estimateMicros = expectedMicros + shotSeconds.length * microsPerGeneratedSecond;
  return { shotSeconds, needsComposition: true, expectedMicros, estimateMicros };
}

export function miniMaxShotInput({ productName, adPrompt, campaignDirection, imageUrl, index, shotCount, durationSeconds }: {
  productName: string; adPrompt: string; imageUrl: string; index: number; shotCount: number; durationSeconds: number;
  campaignDirection?: string;
}) {
  if (shotCount !== 1 && shotCount !== 2 || !Number.isInteger(index) || index < 0 || index >= shotCount)
    throw new Error("Invalid MiniMax take.");
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > miniMaxNativeMaxSeconds)
    throw new Error("Invalid MiniMax take length.");
  const brief = adPrompt.trim();
  if (!brief || brief.length > miniMaxPromptMaxLength || !imageUrl) throw new Error("Supply a product photograph and an ad brief.");
  const framing = shotCount === 1 ? "Stage the complete action from the brief. Establish the product and finish on a clean, readable closing image."
    : index === 0 ? "Film the opening half of this ad. Establish the whole look from the reference, then develop the opening action from the brief. Finish on a stable view suitable for a deliberate editorial cut."
      : "Film the closing half of this ad. Cut to a new take of the same product and setting. Develop the next action or detail in the brief, then hold a clear final view of the garment.";
  return {
    image_url: imageUrl,
    duration: durationSeconds,
    resolution: "1080P",
    prompt_expansion_mode: "quality",
    enable_safety_checker: true,
    prompt: [
      campaignDirection,
      `Brand’s creative brief: ${brief}`,
      `Product: ${productName.trim().slice(0, 160)}.`,
      framing,
      "Use the reference photograph for the garment, styling and subject. Match the color, fabric, seams, pattern and existing labels throughout. Follow the requested camera, setting and action. Avoid invented garment lettering and watermarks.",
    ].filter(Boolean).join("\n"),
  };
}

export function miniMaxComposeInput(shotSeconds: number[], urls: string[]) {
  if (!shotSeconds.length || shotSeconds.length > 2 || shotSeconds.length !== urls.length)
    throw new Error("The ad is missing a take.");
  let timestamp = 0;
  const keyframes = shotSeconds.map((seconds, index) => {
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > miniMaxNativeMaxSeconds || !urls[index])
      throw new Error("Invalid MiniMax take.");
    const duration = seconds * 1_000;
    const frame = { url: urls[index], timestamp, duration };
    timestamp += duration;
    return frame;
  });
  return { tracks: [
    { id: "fashion-ad", type: "video", keyframes },
    { id: "fashion-ad-sound", type: "audio", keyframes },
  ] };
}

export function matchesMiniMaxDuration(pictureSeconds: number | undefined, target: number, assembled: boolean) {
  return typeof pictureSeconds === "number" && Number.isFinite(pictureSeconds) &&
    pictureSeconds >= target - 0.1 && pictureSeconds <= target + (assembled ? 0.1 : 0.8);
}
