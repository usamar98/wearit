import { assetUrl } from "@/lib/brands/content";
import { isUgcModel } from "@/lib/brands/fashion-studio";
import type { PublicJob } from "@/lib/brands/fal-contract";
import {
  audioStep,
  timeSubtitles,
  subtitleFile,
  type Cue,
} from "@/lib/brands/subtitles";

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function audioLevels(file: Blob) {
  try {
    const decoder = new OfflineAudioContext(1, 1, 16000);
    const audio = await decoder.decodeAudioData(await file.arrayBuffer());
    const samples = audio.getChannelData(0);
    const step = Math.round(audio.sampleRate * audioStep);
    const levels = [];
    for (
      let i = 0;
      i < Math.min(samples.length, 10 * audio.sampleRate);
      i += step
    ) {
      let power = 0;
      for (let j = i; j < i + step && j < samples.length; j++)
        power += samples[j] ** 2;
      levels.push(Math.sqrt(power / step));
    }
    return levels;
  } catch {
    // Unsupported audio decoders can still use script-only timing.
    return [];
  }
}

function drawText(ctx: CanvasRenderingContext2D, text: string) {
  const { width, height } = ctx.canvas;
  const size = Math.round(Math.min(width * 0.055, height * 0.057));
  ctx.font = "bold " + size + "px Arial, sans-serif";
  ctx.fillStyle = "#141416df";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = [""];
  for (const word of text.split(" ")) {
    const i = lines.length - 1;
    const next = (lines[i] + " " + word).trim();
    if (lines[i] && ctx.measureText(next).width > width * 0.79)
      lines.push(word);
    else lines[i] = next;
  }
  const boxWidth =
    Math.min(
      width * 0.79,
      Math.max(...lines.map((line) => ctx.measureText(line).width)),
    ) +
    size * 0.9;
  const boxHeight = (lines.length * 1.18 + 0.46) * size;
  const y = height * 0.81 - boxHeight;
  ctx.beginPath();
  ctx.roundRect((width - boxWidth) / 2, y, boxWidth, boxHeight, size * 0.24);
  ctx.fill();
  ctx.fillStyle = "white";
  lines.forEach((line, i) =>
    ctx.fillText(line, width / 2, y + size * (0.85 + i * 1.18), width * 0.79),
  );
}

export async function captionedMp4(
  file: Blob,
  cues: Cue[],
  progress: (amount: number) => void,
) {
  if (!window.VideoEncoder || !window.VideoDecoder)
    throw new Error("WebCodecs unavailable");
  const {
    Input,
    BlobSource,
    MP4,
    Output,
    Mp4OutputFormat,
    BufferTarget,
    Conversion,
    QUALITY_HIGH,
  } = await import("mediabunny");
  const input = new Input({ formats: [MP4], source: new BlobSource(file) });
  try {
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx || !(await input.getPrimaryAudioTrack()))
      throw new Error("Audio or video unavailable");
    const conversion = await Conversion.init({
      input,
      output,
      video: {
        codec: "avc",
        bitrate: QUALITY_HIGH,
        process: (sample) => {
          if (
            canvas.width !== sample.displayWidth ||
            canvas.height !== sample.displayHeight
          ) {
            canvas.width = sample.displayWidth;
            canvas.height = sample.displayHeight;
          }
          sample.draw(ctx, 0, 0);
          const cue = cues.find(
            (c) => sample.timestamp >= c.start && sample.timestamp < c.end,
          );
          if (cue) drawText(ctx, cue.text);
          return canvas;
        },
      },
    });
    if (!conversion.isValid || conversion.discardedTracks.length)
      throw new Error("Track unavailable");
    conversion.onProgress = (value) => progress(Math.round(value * 100));
    await conversion.execute();
    if (!target.buffer) throw new Error("Rendering unavailable");
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    input.dispose();
  }
}

export async function campaignPackage(workspace: string, jobs: PublicJob[]) {
  const { zipSync, strToU8 } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  let size = 0;
  for (const job of jobs) {
    if (!job.assetId || !job.approved || job.state !== "completed") continue;
    const response = await fetch(
      assetUrl(workspace, job.assetId) + "&download=1",
      { cache: "no-store" },
    );
    if (!response.ok)
      throw new Error(
        "Could not load an approved file. Refresh this campaign and try again.",
      );
    const file = await response.blob();
    size += file.size;
    if (size > 150 * 1024 * 1024)
      throw new Error(
        "This campaign exceeds 150 MB. Download the individual files from the studio.",
      );
    const base =
      (isUgcModel(job.modelKey)
        ? "UGC/" + (job.modelKey === "talking-ad" ? "try-on-" : "intro-")
        : job.video
          ? "Videos/video-"
          : "Photos/photo-") + job.id.slice(0, 12);
    const ext = job.video
      ? ".mp4"
      : file.type === "image/png"
        ? ".png"
        : file.type === "image/webp"
          ? ".webp"
          : ".jpg";
    files[base + ext] = new Uint8Array(await file.arrayBuffer());
    if (isUgcModel(job.modelKey) && job.script) {
      files[base + ".txt"] = strToU8(job.script);
      files[base + ".srt"] = strToU8(
        subtitleFile(
          job.subtitleCues?.length &&
            job.subtitleCues.map((c) => c.text).join(" ") === job.subtitleText
            ? job.subtitleCues
            : timeSubtitles(
                job.subtitleText || job.script,
                job.modelKey,
                await audioLevels(file),
              ),
        ),
      );
    }
  }
  if (!Object.keys(files).length)
    throw new Error("Approve a result to download your campaign.");
  downloadBlob(
    new Blob([new Uint8Array(zipSync(files, { level: 0 }))], {
      type: "application/zip",
    }),
    "WearBrief-campaign.zip",
  );
}
