import { fashionFilmDuration } from "./fashion-film";
import { matchesMiniMaxDuration } from "./minimax-ad";
import type { CampaignDeskChoices } from "./campaign-desk-options";

type Box = { type: string; start: number; end: number };

function readBox(bytes: Buffer, p: number, end: number): Box {
  if (end - p < 8) throw new Error("Invalid video container.");
  const size32 = bytes.readUInt32BE(p);
  const header = size32 === 1 ? 16 : 8;
  if (end - p < header) throw new Error("Incomplete video container.");
  const size = size32 === 1 ? Number(bytes.readBigUInt64BE(p + 8)) : size32 || end - p;
  if (!Number.isSafeInteger(size) || size < header || size > end - p) throw new Error("Invalid video box.");
  return { type: bytes.toString("ascii", p + 4, p + 8), start: p + header, end: p + size };
}

function children(bytes: Buffer, start: number, end: number) {
  const entries: Box[] = [];
  for (let p = start; p < end;) {
    if (entries.length >= 4096) throw new Error("Invalid video container.");
    const entry = readBox(bytes, p, end);
    entries.push(entry);
    p = entry.end;
  }
  return entries;
}

function box(boxes: Box[], type: string) {
  const match = boxes.find(entry => entry.type === type);
  if (!match) throw new Error("Incomplete MP4 video.");
  return match;
}

export function hasMp4Brand(bytes: Buffer) {
  const fileType = readBox(bytes, 0, bytes.length);
  if (fileType.type !== "ftyp" || fileType.end - fileType.start < 8 || (fileType.end - fileType.start) % 4) return false;
  for (let p = fileType.start; p < fileType.end; p += 4) {
    if (p === fileType.start + 4) continue; // Minor version, not a brand.
    if (/^(?:isom|iso[2-9]|mp4[12]|avc1|hvc1|hev1|M4V |MSNV|F4V )$/.test(bytes.toString("ascii", p, p + 4)))
      return true;
  }
  return false;
}

function timeline(bytes: Buffer, entry: Box) {
  const v = bytes[entry.start];
  const scalePos = entry.start + (v === 0 ? 12 : 20);
  if (v > 1 || scalePos + (v === 0 ? 8 : 12) > entry.end) throw new Error("Invalid video timeline.");
  const scale = bytes.readUInt32BE(scalePos);
  const ticks = v === 0 ? bytes.readUInt32BE(scalePos + 4) : Number(bytes.readBigUInt64BE(scalePos + 4));
  if (!scale || !Number.isSafeInteger(ticks)) throw new Error("Unknown video length.");
  return { scale, seconds: ticks / scale };
}

function localTrackDuration(bytes: Buffer, media: Box[]) {
  const timing = timeline(bytes, box(media, "mdhd"));
  const minf = box(media, "minf");
  const info = children(bytes, minf.start, minf.end);
  const dinf = box(info, "dinf");
  const dref = box(children(bytes, dinf.start, dinf.end), "dref");
  const refs = children(bytes, dref.start + 8, dref.end);
  if (!refs.length || refs.some(ref => ref.type !== "url " || ref.end - ref.start !== 4 || bytes.readUInt32BE(ref.start) !== 1))
    throw new Error("Choose a video with self-contained media tracks.");
  const table = box(info, "stbl");
  const times = box(children(bytes, table.start, table.end), "stts");
  if (times.start + 8 > times.end) throw new Error("Missing frame timing.");
  const groups = bytes.readUInt32BE(times.start + 4);
  if (!groups || groups !== (times.end - times.start - 8) / 8) throw new Error("Invalid frame timing.");
  let ticks = 0;
  for (let i = 0; i < groups; i++) {
    const position = times.start + 8 + i * 8;
    ticks += bytes.readUInt32BE(position) * bytes.readUInt32BE(position + 4);
  }
  if (ticks <= 0 || !Number.isSafeInteger(ticks)) throw new Error("Invalid frame duration.");
  return Math.max(timing.seconds, ticks / timing.scale);
}

function presentationDuration(bytes: Buffer, track: Box[], scale: number) {
  const header = box(track, "tkhd");
  const version = bytes[header.start];
  const position = header.start + (version === 0 ? 20 : 28);
  if (version > 1 || position + (version === 0 ? 4 : 8) > header.end) throw new Error("Invalid track timeline.");
  const trackTicks = version === 0 ? bytes.readUInt32BE(position) : Number(bytes.readBigUInt64BE(position));
  const edits = track.find(entry => entry.type === "edts");
  if (!edits) return trackTicks / scale;
  const list = box(children(bytes, edits.start, edits.end), "elst");
  const editVersion = bytes[list.start];
  const size = editVersion === 0 ? 12 : 20;
  if (editVersion > 1 || list.start + 8 > list.end) throw new Error("Invalid edit timeline.");
  const entries = bytes.readUInt32BE(list.start + 4);
  if (entries * size !== list.end - list.start - 8) throw new Error("Incomplete edit timeline.");
  let editTicks = 0;
  for (let i = 0; i < entries; i++) {
    const start = list.start + 8 + i * size;
    editTicks += editVersion === 0 ? bytes.readUInt32BE(start) : Number(bytes.readBigUInt64BE(start));
  }
  return Math.max(trackTicks, editTicks) / scale;
}

// Read the fixed movie timeline and the frame timing table. Some phone MP4s
// report slightly different track and movie lengths, so use the longest one.
export function inspectStudioVideo(bytes: Buffer) {
  const boxes = children(bytes, 0, bytes.length);
  if (!hasMp4Brand(bytes) || !boxes.some(b => b.type === "mdat" && b.end > b.start) || boxes.some(b => b.type === "moof"))
    throw new Error("Choose a self-contained MP4 video.");
  const nested = (entry: Box) => children(bytes, entry.start, entry.end);
  const movie = nested(box(boxes, "moov"));
  const movieTime = timeline(bytes, box(movie, "mvhd"));
  let durationSeconds = movieTime.seconds;
  let pictureDurationSeconds = 0;
  let hasAudio = false;
  let width = 0, height = 0;
  for (const track of movie.filter(entry => entry.type === "trak")) {
    const trackBoxes = nested(track);
    const media = nested(box(trackBoxes, "mdia"));
    const mediaSeconds = localTrackDuration(bytes, media);
    durationSeconds = Math.max(durationSeconds, mediaSeconds, presentationDuration(bytes, trackBoxes, movieTime.scale));
    const handler = box(media, "hdlr");
    if (handler.start + 12 > handler.end) continue;
    const handlerType = bytes.toString("ascii", handler.start + 8, handler.start + 12);
    if (handlerType === "soun") hasAudio = true;
    if (handlerType !== "vide") continue;
    pictureDurationSeconds = mediaSeconds;
    if (width || height) throw new Error("Choose a video with a single picture track.");
    const tkhd = box(trackBoxes, "tkhd");
    if (tkhd.end - tkhd.start < 84) throw new Error("Missing video dimensions.");
    width = bytes.readUInt32BE(tkhd.end - 8) / 65536;
    height = bytes.readUInt32BE(tkhd.end - 4) / 65536;
  }
  if (width < 1 || height < 1 || !Number.isFinite(durationSeconds) || durationSeconds <= 0)
    throw new Error("Missing video track.");
  return { width: Math.ceil(width), height: Math.ceil(height), durationSeconds, pictureDurationSeconds, hasAudio };
}

export function usableClipLength(seconds: unknown, motionReference: boolean) {
  return typeof seconds === "number" && Number.isFinite(seconds) &&
    seconds > 0 && seconds <= 10 && (!motionReference || seconds >= 3);
}

export function matchesFashionFilmOutput(info: ReturnType<typeof inspectStudioVideo> | undefined, withSpeech: boolean) {
  return !!info && Math.abs(info.pictureDurationSeconds - fashionFilmDuration) <= 0.5 && (!withSpeech || info.hasAudio);
}

export function matchesMiniMaxOutput(info: ReturnType<typeof inspectStudioVideo> | undefined, requestedSeconds: number, ratio?: CampaignDeskChoices["ratio"]) {
  if (info && ratio) {
    const [w, h] = ratio.split(":").map(Number);
    // Native codec dimensions may round to nearby multiples of sixteen.
    if (Math.abs(info.width / info.height / (w / h) - 1) > 0.02) return false;
  }
  return !!info?.hasAudio && matchesMiniMaxDuration(info.pictureDurationSeconds, requestedSeconds, true) &&
    matchesMiniMaxDuration(info.durationSeconds, requestedSeconds, true);
}
