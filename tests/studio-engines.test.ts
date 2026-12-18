import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import {
  generationRequest,
  findStudioQuote,
} from "../src/lib/brands/fal-contract";
import {
  studioQuotes,
  providerInput,
  submissionIssue,
} from "../src/lib/brands/fal-registry";
import {
  defaultDirectorBrief,
  directorVideoFields,
} from "../src/lib/brands/fashion-director";
import { advanceSpeech, scribeCues } from "../src/lib/brands/speech-workflow";
import type { BrandJob } from "../src/lib/brands/credits";

const base = {
  workspaceId: randomUUID(),
  requestKey: randomUUID(),
  campaignId: randomUUID(),
  productId: randomUUID(),
  rightsConfirmed: true,
  confirmUsd: 1,
  confirmCredits: 20,
};
const live = studioQuotes(
  {
    FAL_KEY: "fixture",
    ENABLE_BRAND_GENERATION: "true",
    ENABLE_VIDEO_GENERATION: "true",
    BRAND_DAILY_GENERATION_USD: "10",
    FAL_PRICING_VERIFIED_AT: "2026-12-18",
  },
  Date.parse("2026-12-18T12:00:00Z"),
);
const garment = { name: "Coat", category: "Coats" };
const sourceAssetId = randomUUID();
const clip = "https://fal.media/studio.mp4";
const url = "https://fal.media/studio.jpg";

test("Nano Banana 3 keeps portrait, product, place and all three resolutions in both photo paths", () => {
  const director = {
    ...defaultDirectorBrief,
    location: randomUUID(),
    model: randomUUID(),
  };
  for (const [model, resolution] of [
    ["banana-3", "1K"],
    ["banana-3-2k", "2K"],
    ["banana-3-4k", "4K"],
  ]) {
    const preview = generationRequest.parse({
      ...base,
      model,
      director,
      ratio: director.ratio,
    });
    const body = providerInput(preview, garment, "coat", "face", undefined, {
      locationUrl: "studio",
    });
    assert.equal(body.resolution, resolution);
    assert.deepEqual(body.image_urls, ["coat", "face", "studio"]);
    assert.equal(body.enable_web_search, false);
    const photo = providerInput(
      generationRequest.parse({ ...base, model }),
      garment,
      "coat",
    );
    assert.equal(photo.resolution, resolution);
  }
});

test("Kling and Muse price the reviewed length and bind the camera and approved source", () => {
  for (const [model, seconds, expected] of [
    ["video-kling45", 45, 8.865],
    ["video-muse", 30, 2.4],
    ["video-draft", 5, 0.245],
  ] as const) {
    const director = {
      ...defaultDirectorBrief,
      seconds,
      camera: "track",
      engine: model,
    } as const;
    const q = findStudioQuote(live, model, seconds)!;
    assert.equal(q.estimatedUsd, expected);
    const input = generationRequest.parse({
      ...base,
      sourceAssetId,
      ratio: "9:16",
      director,
      ...directorVideoFields(director),
      confirmPremium: true,
      confirmVideo: true,
      confirmCredits: q.credits,
      confirmUsd: q.estimatedUsd,
    });
    assert.equal(submissionIssue(input, q), null);
    assert.ok(submissionIssue({ ...input, confirmUsd: 0.01 }, q));
    const body = providerInput(input, garment, url);
    assert.equal(body.duration, seconds);
    assert.equal(body.start_image_url ?? body.image_url, url);
    assert.match(String(body.prompt), /Track backwards/);
    assert.equal(
      generationRequest.safeParse({ ...input, durationSeconds: seconds - 1 })
        .success,
      false,
    );
  }
  assert.equal(findStudioQuote(live, "video-muse", 31), undefined);
  assert.equal(findStudioQuote(live, "video-kling45", 46), undefined);
});

test("finishing is a separate charge and only the server supplies the draft ID", () => {
  const director = { ...defaultDirectorBrief, engine: "video-draft" };
  const finish = {
    ...base,
    director,
    sourceAssetId,
    ratio: "9:16",
    model: "video-finish",
    durationSeconds: 5,
    draftAssetId: randomUUID(),
  };
  assert.equal(
    generationRequest.safeParse({ ...finish, draftId: "client-draft" }).success,
    false,
  );
  assert.equal(
    generationRequest.safeParse({ ...finish, draftAssetId: undefined }).success,
    false,
  );
  const valid = generationRequest.parse(finish);
  assert.throws(() => providerInput(valid, garment, url));
  assert.deepEqual(
    providerInput(valid, garment, url, undefined, undefined, {
      draftId: "private",
    }),
    { draft_id: "private" },
  );
  assert.equal(findStudioQuote(live, "video-finish", 5)?.estimatedUsd, 0.985);
});

test("Kling motion uses the reviewed workspace reference and never transfers audio", () => {
  const director = {
    ...defaultDirectorBrief,
    engine: "video-motion",
    motionAssetId: randomUUID(),
    seconds: 12,
  } as const;
  const valid = generationRequest.parse({
    ...base,
    director,
    ratio: "9:16",
    sourceAssetId,
    ...directorVideoFields(director),
  });
  assert.equal(
    generationRequest.safeParse({ ...valid, motionAssetId: randomUUID() })
      .success,
    false,
  );
  const body = providerInput(valid, garment, url, undefined, undefined, {
    motionUrl: clip,
  });
  assert.equal(body.video_url, clip);
  assert.equal(body.character_orientation, "video");
  assert.equal(body.keep_original_sound, false);
  assert.equal(findStudioQuote(live, "video-motion", 12)?.estimatedUsd, 2.016);
});

test("speech workflow claims each follow-up once across concurrent refreshes and times cues from Scribe", async () => {
  const endpoint = "meta/muse-video-2/image-to-video";
  for (const model of ["ugc-muse", "ugc-voice"]) {
    const input = generationRequest.parse({
      ...base,
      model,
      script: "Look here.",
      sourceAssetId,
    });
    const body = providerInput(input, garment, url);
    assert.equal(body.duration, 10);
    assert.equal(
      String(body.prompt).includes(input.script!),
      model === "ugc-muse",
    );
    let job: BrandJob = {
      id: randomUUID(),
      workspace_id: base.workspaceId,
      user_id: randomUUID(),
      request_key: base.requestKey,
      operation: "product-video",
      provider: "fal",
      state: "processing",
      kind: "generation",
      credits: 17,
      estimate_micros: 826000,
      actual_micros: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      provider_request_id: "original-id",
      payload: { model, script: input.script },
      result: {},
    };
    const calls: string[] = [];
    const result = async (name: string) =>
      name.endsWith("eleven-v4")
        ? { audio: { url: "https://fal.media/a.mp3" } }
        : name.endsWith("scribe-v2")
          ? {
              words: [
                { text: "Look", type: "word", start: 0.24, end: 0.53 },
                { text: "here.", type: "word", start: 0.55, end: 1.24 },
              ],
            }
          : { video: { url: clip } };
    const io = {
      canSubmit: true,
      result,
      latest: async () => job,
      audio: async () => "data:audio/mp4;base64,AA==",
      submit: async (name: string) => {
        calls.push(name);
        return "followup-" + calls.length;
      },
      poll: async (name: string) => ({
        status: "ready" as const,
        data: await result(name),
      }),
      save: async (expected: BrandJob, state: Record<string, unknown>) =>
        expected === job ? (job = { ...job, result: state }) : null,
    };
    for (let i = 0; i < (model === "ugc-muse" ? 1 : 3); i++)
      await Promise.all([
        advanceSpeech(job, endpoint, io),
        advanceSpeech(job, endpoint, io),
      ]);
    const finished = await advanceSpeech(job, endpoint, io);
    assert.equal(finished.kind, "ready");
    assert.deepEqual(scribeCues(finished.transcript, 10), [
      { text: "Look here.", start: 0.24, end: 1.24 },
    ]);
    assert.deepEqual(
      calls.map((k) => k.split("/").at(-1)),
      model === "ugc-muse"
        ? ["scribe-v2"]
        : ["eleven-v4", "merge-audio-video", "scribe-v2"],
    );
    assert.ok(!JSON.stringify(job.result).includes("https"));
  }
});
