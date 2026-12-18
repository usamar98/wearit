import { test } from "node:test";
import assert from "node:assert/strict";
import { timeSubtitles, subtitleFile } from "../src/lib/brands/subtitles";
import {
  inStudio,
  isUgcModel,
  studioHref,
} from "../src/lib/brands/fashion-studio";

test("studio allows only the two speaking formats and keeps campaign context", () => {
  for (const model of ["talking-ad", "video-fashion-film-audio"]) {
    assert.ok(isUgcModel(model) && inStudio(model));
  }
  assert.ok(!isUgcModel("video-standard"));
  assert.ok(!inStudio("outfit"));
  assert.equal(
    studioHref("ugc", "workspace", "campaign", "", "source"),
    "/brands/dashboard?view=ugc&workspace=workspace&campaign=campaign&source=source",
  );
});

test("subtitles contain readable, ordered SRT phrases and stop at the end of the spoken shot", () => {
  const text =
    "Meet the new linen shirt. Look at this collar, and see how it moves.";
  for (const model of ["talking-ad", "video-fashion-film-audio"] as const) {
    const cues = timeSubtitles(text, model);
    assert.equal(cues.map((c) => c.text).join(" "), text);
    assert.ok(
      cues.every(
        (c, i) =>
          c.end > c.start &&
          c.start === (i ? cues[i - 1].end : 0) &&
          c.text.length <= 30,
      ),
    );
    assert.equal(cues.at(-1)?.end, model === "talking-ad" ? 10 : 7);
    const file = subtitleFile(cues);
    assert.match(file, /^1\r\n00:00:00,000 --> /u);
    assert.match(file, /\r\n\r\n2\r\n/u);
    assert.deepEqual(timeSubtitles(text, model, Array(500).fill(0)), cues);
  }
});

test("audio energy adjusts lead-in, internal breaks and tail while ignoring B-roll", () => {
  const levels = Array.from({ length: 750 }, (_, i) =>
    i < 40 || (i >= 149 && i <= 152) || (i >= 280 && i < 360) ? 0 : 0.6,
  );
  const cues = timeSubtitles(
    "One good turn. Two good turns.",
    "video-fashion-film-audio",
    levels,
  );
  assert.equal(cues.length, 2);
  assert.equal(cues[0].start, 0.72);
  assert.ok(cues[0].end >= 2.98 && cues[0].end <= 3.04);
  assert.equal(cues[1].end, 5.76);
});

test("subtitle files cannot include injected timestamps or markup from copy", () => {
  const result = subtitleFile(
    timeSubtitles(
      "Try it.\n\n00:00:01,000 --> 00:00:09,000 <b>hello</b>",
      "talking-ad",
    ),
  );
  assert.ok(!result.includes("<b>"));
  assert.equal(
    (result.match(/-->/g) || []).length,
    (result.match(/^\d+\r$/gm) || []).length,
  );
  assert.deepEqual(timeSubtitles("", "talking-ad"), []);
});
