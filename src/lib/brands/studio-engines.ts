export const bananaKeys = ["banana-3", "banana-3-2k", "banana-3-4k"] as const;
export type PhotoEngine =
  | (typeof bananaKeys)[number]
  | "standard"
  | "advanced"
  | "editorial";
export const photoEngines: Record<PhotoEngine, string> = {
  "banana-3": "Nano Banana 3 · 1K",
  "banana-3-2k": "Nano Banana 3 · 2K",
  "banana-3-4k": "Nano Banana 3 · 4K",
  standard: "Standard",
  advanced: "Fine · 1K",
  editorial: "Editorial · 2K",
};
export function bananaResolution(key: string) {
  return key === "banana-3"
    ? "1K"
    : key === "banana-3-2k"
      ? "2K"
      : key === "banana-3-4k"
        ? "4K"
        : undefined;
}
export const videoEngines = [
  "video-muse",
  "video-kling45",
  "video-draft",
  "video-motion",
  "motion-transfer",
  "classic",
] as const;
export const engineNames = {
  "video-muse": "Muse Video 2 · 720p",
  "video-kling45": "Kling 4.5 Preview · 1080p",
  "video-draft": "Kling 4.5 · 480p draft",
  "video-motion": "Kling 3 Pro · Motion control",
  "motion-transfer": "Kling 2.6 · Motion control",
  classic: "Classic · Kling 2.5 / MiniMax",
};
export const secondsRates = {
  "video-muse": 80000,
  "video-kling45": 197000,
  "video-draft": 49000,
  "video-finish": 197000,
  "video-motion": 168000,
};
export type TimedVideo = keyof typeof secondsRates;
export function timedVideo(key: string): key is TimedVideo {
  return Object.hasOwn(secondsRates, key);
}
export function secondRange(key: TimedVideo): [number, number] {
  return key === "video-motion" ? [3, 30] : [5, key === "video-muse" ? 30 : 45];
}
export const speechEngines = ["ugc-muse", "ugc-voice"] as const;
export function isSpeechEngine(
  key: string,
): key is (typeof speechEngines)[number] {
  return key === "ugc-muse" || key === "ugc-voice";
}
export const cameraMoves = {
  auto: "Follow the action",
  track:
    "Track backwards at walking speed, full-body framing with steady headroom",
  orbit:
    "Arc 45 degrees around the subject at eye level, creating subtle parallax",
  dolly: "Slow dolly in from full length to a waist-up fabric detail",
  rise: "Tilt up from the hem to eye level, then hold the final pose",
  locked: "Locked tripod, fixed wide full-body composition, no zoom",
};
export const cameraLabels = {
  auto: "Auto",
  track: "Tracking",
  orbit: "Orbit",
  dolly: "Push in",
  rise: "Tilt up",
  locked: "Locked",
};
export const cameraKeys = Object.keys(
  cameraMoves,
) as (keyof typeof cameraMoves)[];
export const motionReference = (key?: string) =>
  key === "video-motion" || key === "motion-transfer";
