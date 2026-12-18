import { z } from "zod";
import type { BrandJob } from "./credits";
import { acceptedId, outputLocation } from "./fal-transport";
import type { QueueOutput } from "./minimax-workflow";
import type { Cue } from "./subtitles";

const voice = "elevenlabs/tts/eleven-v4";
const merge = "fal-ai/ffmpeg-api/merge-audio-video";
const scribe = "fal-ai/elevenlabs/speech-to-text/scribe-v2";
const words = z.object({
  words: z
    .array(
      z.object({
        type: z.string(),
        text: z.string().max(100),
        start: z.number().nonnegative().nullable(),
        end: z.number().nonnegative().nullable(),
      }),
    )
    .max(256),
});
export function scribeCues(value: unknown, seconds: number): Cue[] {
  const transcript = words.safeParse(value);
  if (!transcript.success) return [];
  const cues: Cue[] = [];
  for (const word of transcript.data.words) {
    const { start, end } = word;
    const text = word.text.trim();
    if (
      !text ||
      word.type !== "word" ||
      start === null ||
      end === null ||
      end <= start ||
      start >= seconds
    )
      continue;
    const last = cues.at(-1);
    if (
      last &&
      start - last.end < 0.45 &&
      last.text.length + text.length < 38 &&
      start - last.start < 2.4 &&
      !/[.!?]$/.test(last.text)
    ) {
      last.text += " " + text;
      last.end = Math.min(seconds, Math.max(last.end, end));
    } else if (!last || start >= last.end)
      cues.push({ text, start, end: Math.min(seconds, end) });
  }
  return cues.map((c) => c.text).join(" ").length <= 320 ? cues : [];
}
type IO = {
  poll: (endpoint: string, id: string) => Promise<QueueOutput>;
  result: (endpoint: string, id: string) => Promise<unknown>;
  submit: (endpoint: string, body: object) => Promise<string>;
  save: (
    job: BrandJob,
    state: Record<string, unknown>,
  ) => Promise<BrandJob | null>;
  latest: () => Promise<BrandJob>;
  canSubmit: boolean;
  audio: (data: unknown) => Promise<string | null>;
};
type Step =
  | { kind: "ready"; data: unknown; transcript: unknown; requestIds: string[] }
  | { kind: "working" | "review"; job: BrandJob }
  | { kind: "failed" };
function audioUrl(data: unknown) {
  const { audio } = z.object({ audio: z.object({ url: z.url() }) }).parse(data);
  return outputLocation({ video: audio }, true).href;
}
// The original queue ID stays attached to the reservation. A compare-and-set
// claims each following stage before dispatch, including across cron / tab races.
export async function advanceSpeech(
  job: BrandJob,
  endpoint: string,
  io: IO,
): Promise<Step> {
  const narration = job.payload.model === "ugc-voice";
  const stages = narration
    ? [endpoint, voice, merge, scribe]
    : [endpoint, scribe];
  const ids = [
    acceptedId(job.provider_request_id),
    ...z
      .array(z.string())
      .max(stages.length - 1)
      .parse(job.result.speechIds ?? [])
      .map(acceptedId),
  ];
  const index = ids.length - 1;
  const current = stages[index];
  const working = async (): Promise<Step> => ({
    kind: "working",
    job: await io.latest(),
  });
  async function review(expected: BrandJob): Promise<Step> {
    const held = await io.save(expected, {
      ...expected.result,
      speechHold: true,
      message:
        "Check the existing speech request before continuing. Reserved spend is held for review.",
    });
    return held ? { kind: "review", job: held } : working();
  }
  if (job.result.speechHold) return { kind: "review", job };
  if (typeof job.result.startingAt === "number")
    return Date.now() - job.result.startingAt > 120000
      ? review(job)
      : { kind: "working", job };
  const output = await io.poll(current, ids[index]);
  if (output.status === "waiting") return { kind: "working", job };
  if (current === scribe)
    return {
      kind: "ready",
      data: await io.result(stages[index - 1], ids[index - 1]),
      transcript: output.status === "ready" ? output.data : null,
      requestIds: ids,
    };
  if (output.status === "unbilled")
    return index === 0 ? { kind: "failed" } : review(job);
  if (!io.canSubmit) return review(job);
  const next = stages[index + 1];
  const nativeTrack =
    next === scribe && !narration ? await io.audio(output.data) : null;
  // Keep a usable approved take when the provider sends an unsupported audio
  // stream. The existing script-based caption editor still works offline.
  if (next === scribe && !narration && !nativeTrack)
    return {
      kind: "ready",
      data: output.data,
      transcript: null,
      requestIds: ids,
    };
  const body =
    next === voice
      ? {
          text: job.payload.script,
          voice: "Rachel",
          output_format: "mp3_44100_128",
        }
      : next === merge
        ? {
            audio_url: audioUrl(output.data),
            video_url: outputLocation(await io.result(endpoint, ids[0]), true)
              .href,
            video_fill: "none",
          }
        : {
            audio_url: narration
              ? audioUrl(await io.result(voice, ids[1]))
              : nativeTrack,
            diarize: false,
            tag_audio_events: false,
          };
  const message =
    next === voice
      ? "Recording the Eleven v4 narration."
      : next === merge
        ? "Mixing the narration with the film."
        : "Timing subtitles with Scribe v2.";
  const claimed = await io.save(job, {
    speechIds: ids.slice(1),
    startingAt: Date.now(),
    message,
  });
  if (!claimed) return working();
  try {
    const id = acceptedId(await io.submit(next, body));
    const saved = await io.save(claimed, {
      speechIds: [...ids.slice(1), id],
      message,
    });
    return saved ? { kind: "working", job: saved } : working();
  } catch {
    return review(claimed);
  }
}
