import type { UgcModel } from "./fashion-studio";

export type Cue = { start: number; end: number; text: string };
export const audioStep = 0.02;
export const speechWindow = (model: UgcModel) =>
  model === "video-fashion-film-audio" ? 7 : 10;

function phrases(script: string) {
  const parts: string[] = [];
  let phrase = "";
  let count = 0;
  // Bound long unbroken words too, so subtitles stay inside a vertical frame.
  for (const word of script.replace(/[<>]/g, "").match(/\S{1,30}/gu) || []) {
    if (
      phrase &&
      (phrase.length + word.length >= 30 ||
        count === 5 ||
        (count >= 2 && /[.!?,:;…]["”']?$/u.test(phrase)))
    ) {
      parts.push(phrase);
      phrase = "";
      count = 0;
    }
    phrase = phrase ? phrase + " " + word : word;
    count++;
  }
  if (phrase) parts.push(phrase);
  return parts;
}

// Approximate timing from the approved words and pauses in the native audio.
// No transcription service. Ignore the two non-speaking shots of an introduction.
export function timeSubtitles(
  script: string,
  model: UgcModel,
  levels: number[] = [],
): Cue[] {
  const groups = phrases(script);
  if (!groups.length) return [];
  const length = speechWindow(model);
  const audio = levels.slice(0, Math.round(length / audioStep));
  const peak = Math.max(0, ...audio);
  const threshold = Math.max(0.002, peak * 0.09);
  const start = audio.findIndex((v) => v > threshold);
  const last = audio.findLastIndex((v) => v > threshold);
  const usable =
    start >= 0 &&
    (last - start) * audioStep >=
      Math.min(length / 2, Math.max(0.65, groups.length * 0.5));
  const from = usable ? Math.max(0, start * audioStep - 0.08) : 0;
  const to = usable ? Math.min(length, (last + 1) * audioStep + 0.16) : length;
  const weights = groups.map((group) => Math.max(6, group.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let elapsed = 0;
  const edges = [from];
  for (let i = 0; i < groups.length - 1; i++) {
    elapsed += weights[i];
    const expected = from + ((to - from) * elapsed) / total;
    const radius = Math.min(
      0.42,
      (0.33 * (to - from) * Math.min(weights[i], weights[i + 1])) / total,
    );
    let edge = expected;
    if (usable) {
      let best = Infinity;
      for (
        let j = Math.ceil((expected - radius) / audioStep);
        j <= Math.floor((expected + radius) / audioStep);
        j++
      ) {
        const level = audio[j];
        if (!(level < threshold)) continue;
        const score =
          (level + (audio[j - 1] ?? level) + (audio[j + 1] ?? level)) /
            (3 * peak) +
          0.12 * Math.abs(j * audioStep - expected);
        if (score < best) {
          best = score;
          edge = j * audioStep;
        }
      }
    }
    edges.push(edge);
  }
  edges.push(to);
  return groups.map((text, i) => ({
    text,
    start: Number(edges[i].toFixed(3)),
    end: Number(edges[i + 1].toFixed(3)),
  }));
}

function timestamp(seconds: number) {
  const ms = Math.round(1000 * seconds);
  return (
    "00:00:" +
    String(Math.floor(ms / 1000)).padStart(2, "0") +
    "," +
    String(ms % 1000).padStart(3, "0")
  );
}

export function subtitleFile(cues: Cue[]) {
  return cues
    .map(({ start, end, text }, index) =>
      [
        String(index + 1),
        timestamp(start) + " --> " + timestamp(end),
        text,
        "",
      ].join("\r\n"),
    )
    .join("\r\n");
}
