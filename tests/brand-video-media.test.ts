import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { outputLocation } from "../src/lib/brands/fal-transport";
import { inspectStudioVideo, matchesFashionFilmOutput, usableClipLength } from "../src/lib/brands/video-media";

const sample = readFileSync("tests/fixtures/brand-sample.mp4");

test("motion references and upscaling use the clip's actual track and duration", () => {
  assert.deepEqual(inspectStudioVideo(sample), { width: 90, height: 160, durationSeconds: 5, pictureDurationSeconds: 5, hasAudio: false });
  for (const seconds of [3, 5, 10]) assert.equal(usableClipLength(seconds, true), true);
  for (const seconds of ["5", null, 0, Infinity, 10.01]) assert.equal(usableClipLength(seconds, false), false);
  assert.equal(usableClipLength(1, true), false);
  assert.equal(usableClipLength(1, false), true);
});

test("spoken films require native audio and a full-length video track before publication", () => {
  const clip = inspectStudioVideo(sample);
  const film = inspectStudioVideo(readFileSync("tests/fixtures/brand-fashion-film.mp4"));
  assert.equal(film.pictureDurationSeconds, 15);
  assert.equal(film.hasAudio, true);
  assert.equal(matchesFashionFilmOutput(film, true), true);
  assert.equal(matchesFashionFilmOutput(clip, false), false);
  assert.equal(matchesFashionFilmOutput({ ...film, pictureDurationSeconds: 5 }, true), false);
  assert.equal(matchesFashionFilmOutput({ ...film, hasAudio: false }, false), true);
  assert.equal(matchesFashionFilmOutput({ ...film, hasAudio: false }, true), false);
  assert.equal(matchesFashionFilmOutput(undefined, false), false);
});

test("timelines include actual sample timing, even when the movie header is shorter", () => {
  const clip = Buffer.from(sample);
  const timeTable = clip.indexOf("stts") + 4;
  const sampleCount = clip.readUInt32BE(timeTable + 8);
  clip.writeUInt32BE(sampleCount * 3, timeTable + 8);
  const { durationSeconds } = inspectStudioVideo(clip);
  assert.equal(durationSeconds, 15);
  assert.equal(usableClipLength(durationSeconds, true), false);
});

test("longer audio and presentation edits count towards the ten-second reservation", () => {
  const trackStart = sample.indexOf("trak") - 4;
  const end = trackStart + sample.readUInt32BE(trackStart);
  const audioTrack = Buffer.from(sample.subarray(trackStart, end));
  audioTrack.write("soun", audioTrack.indexOf("hdlr") + 12);
  const samples = audioTrack.indexOf("stts") + 12;
  audioTrack.writeUInt32BE(audioTrack.readUInt32BE(samples) * 4, samples);
  const extended = Buffer.concat([sample.subarray(0, end), audioTrack, sample.subarray(end)]);
  const movie = extended.indexOf("moov") - 4;
  extended.writeUInt32BE(extended.readUInt32BE(movie) + audioTrack.length, movie);
  assert.equal(inspectStudioVideo(extended).durationSeconds, 20);

  const clip = Buffer.from(sample);
  const editDuration = clip.indexOf("elst") + 12;
  clip.writeUInt32BE(clip.readUInt32BE(editDuration) * 3, editDuration);
  assert.equal(inspectStudioVideo(clip).durationSeconds, 15);
});

test("reject incomplete files and tracks whose media is external", () => {
  assert.throws(() => inspectStudioVideo(sample.subarray(0, sample.length - 1)));
  const clip = Buffer.from(sample);
  clip.writeUInt32BE(0, clip.indexOf("url ") + 4);
  assert.throws(() => inspectStudioVideo(clip), /self-contained/);
  assert.throws(() => inspectStudioVideo(Buffer.from("other media")));
});

test("the documented upscaler video location is scoped to fal's storage bucket", () => {
  const fal = "https://storage.googleapis.com/falserverless/example_outputs/upscale.mp4";
  assert.equal(outputLocation({ video: { url: fal } }, true).href, fal);
  for (const url of [fal.replace("/falserverless/", "/another-bucket/"), fal.replace(".com/", ".com.example.org/")])
    assert.throws(() => outputLocation({ video: { url } }, true));
});
