import test from "node:test";
import assert from "node:assert/strict";
import type { BrandJob } from "../src/lib/brands/credits";
import { advanceMiniMax, type QueueOutput } from "../src/lib/brands/minimax-workflow";
import { miniMaxComposeEndpoint, miniMaxEndpoint } from "../src/lib/brands/minimax-ad";
import { matchesMiniMaxOutput } from "../src/lib/brands/video-media";

test("a composed MP4 must have sound and match the chosen duration in picture and container", () => {
  const correct = { width: 1080, height: 1920, durationSeconds: 30.064, pictureDurationSeconds: 30, hasAudio: true };
  assert.equal(matchesMiniMaxOutput(correct, 30), true);
  assert.equal(matchesMiniMaxOutput({ ...correct, hasAudio: false }, 30), false);
  assert.equal(matchesMiniMaxOutput({ ...correct, durationSeconds: 30.7 }, 30), false);
  assert.equal(matchesMiniMaxOutput({ ...correct, pictureDurationSeconds: 29.1 }, 30), false);
  assert.equal(matchesMiniMaxOutput(undefined, 30), false);
  assert.equal(matchesMiniMaxOutput(correct, 30, "9:16"), true);
  assert.equal(matchesMiniMaxOutput(correct, 30, "16:9"), false);
});

function fixture(seconds = 30) {
  const now = Date.now();
  const first = "minimax-take-1";
  let row: BrandJob = {
    id: "test-job", provider_request_id: first, result: {}, state: "processing",
    workspace_id: "workspace", user_id: "owner", request_key: "test-job", kind: "generation", provider: "fal",
    operation: "product-video", credits: 103, estimate_micros: 5126000, actual_micros: null,
    payload: { title: "Tweed jacket", durationSeconds: seconds, adPrompt: "Track the model, then show the lapel." },
    created_at: new Date(now).toISOString(), updated_at: new Date(now).toISOString(),
  };
  const posts: {endpoint: string; body: object}[] = [];
  const result = async (endpoint: string, id: string) => endpoint === miniMaxComposeEndpoint
    ? { video_url: "https://fal.media/final.mp4" } : { video: { url: "https://fal.media/" + id + ".mp4" } };
  const io = {
    now, canSubmit: true, latest: async () => row, result,
    source: async () => "https://private.storage.example/product",
    poll: async (endpoint: string, id: string): Promise<QueueOutput> => ({ status: "ready", data: await result(endpoint,id) }),
    async submit(endpoint: string, body: object) {
      posts.push({ endpoint, body });
      return "request-number-" + posts.length;
    },
    async save(expected: BrandJob, result: Record<string, unknown>) {
      if (expected !== row) return null;
      row = { ...row, result };
      return row;
    },
  };
  return { io, first, posts, row: () => row };
}

test("concurrent refresh and cron advance a 30-second job once per paid stage and preserve clip order", async () => {
  const f = fixture();
  f.row().payload.videoDirection = "Track the runway walk in the daylight studio.";
  for (const endpoint of [miniMaxEndpoint, miniMaxComposeEndpoint]) {
    const before = f.row();
    await Promise.all([advanceMiniMax(before, f.io), advanceMiniMax(before, f.io), advanceMiniMax(before, f.io)]);
    assert.equal(f.posts.filter(p => p.endpoint === endpoint).length, 1);
  }
  const shot = f.posts[0].body as { duration: number; image_url: string; prompt: string };
  assert.equal(shot.duration, 15);
  assert.equal(shot.image_url, "https://private.storage.example/product");
  assert.match(shot.prompt, /lapel/);
  assert.match(shot.prompt, /runway walk in the daylight studio/);
  const mix = f.posts[1].body as {tracks:{keyframes:unknown[]}[]};
  assert.deepEqual(mix.tracks[0].keyframes, [
    { url: "https://fal.media/minimax-take-1.mp4", timestamp: 0, duration: 15000 },
    { url: "https://fal.media/request-number-1.mp4", timestamp: 15000, duration: 15000 },
  ]);
  assert.ok(!JSON.stringify(f.row().result).includes("https://"));
  assert.deepEqual(await advanceMiniMax(f.row(), f.io), {
    kind: "ready", data: {video:{url:"https://fal.media/final.mp4"}},
    requestIds: [f.first, "request-number-1", "request-number-2"],
  });
});

test("a five-second job trims its native take and only publishes the composited result", async () => {
  const f = fixture(5);
  await advanceMiniMax(f.row(), f.io);
  assert.deepEqual(f.posts.map(p => p.endpoint), [miniMaxComposeEndpoint]);
  const mix = f.posts[0].body as {tracks:{keyframes:{duration:number}[]}[]};
  assert.equal(mix.tracks[0].keyframes[0].duration, 5000);
  assert.equal((await advanceMiniMax(f.row(), f.io)).kind, "ready");
});

test("retirement settles existing renders without ordering another take or composition", async () => {
  for (const seconds of [5, 30]) {
    const f = fixture(seconds);
    const { poll, latest, save, now } = f.io;
    const io = { settleOnly: true, poll, latest, save, now } as const;
    assert.equal((await advanceMiniMax(f.row(), io)).kind, "review");
    const progress = f.row().result.miniMax as { completedShots: string[]; active: {phase: string} };
    assert.deepEqual(progress.completedShots, [f.first]);
    assert.equal(progress.active.phase, "hold");
    assert.equal((await advanceMiniMax(f.row(), io)).kind, "review");
    assert.deepEqual(f.posts, []);
  }
  const f = fixture(5);
  await advanceMiniMax(f.row(), f.io); // The fixture already submitted its final assembly before retirement.
  const { poll, latest, save, now } = f.io;
  assert.equal((await advanceMiniMax(f.row(), { settleOnly: true, poll, latest, save, now })).kind, "ready");
  assert.equal(f.posts.length, 1);
});

test("a lost paid-stage acknowledgement goes on hold and repeated polls do not submit it again", async () => {
  const f = fixture();
  const oldSubmit = f.io.submit;
  f.io.submit = async (...args) => {
    await oldSubmit(...args);
    throw Error("Lost acknowledgement");
  };
  const before = f.row();
  await Promise.all([advanceMiniMax(before, f.io), advanceMiniMax(before, f.io)]);
  assert.equal((await advanceMiniMax(f.row(), f.io)).kind, "review");
  assert.equal(f.posts.length, 1);
  assert.match(JSON.stringify(f.row().result), /minimax-take-1/);
});

test("a crash after claiming a stage cannot replay a charge even when the original poll timed out", async () => {
  const f = fixture();
  const originalSave = f.io.save;
  let writes = 0;
  f.io.save = async (...args) => {
    if (++writes > 1) throw Error("Database unavailable");
    return originalSave(...args);
  };
  await assert.rejects(advanceMiniMax(f.row(), f.io), /Database unavailable/);
  f.io.save = originalSave;
  assert.equal((await advanceMiniMax(f.row(), f.io)).kind, "working");
  f.io.now += 6 * 60_000;
  assert.equal((await advanceMiniMax(f.row(), f.io)).kind, "review");
  assert.equal(f.posts.length, 1);
});

test("only an unbilled failure before any completed take releases the entire reservation", async () => {
  const f = fixture();
  const poll = f.io.poll;
  f.io.poll = async () => ({ status: "unbilled" });
  assert.equal((await advanceMiniMax(f.row(), f.io)).kind, "failed");
  f.io.poll = poll;
  await advanceMiniMax(f.row(), f.io);
  f.io.poll = async () => ({ status: "unbilled" });
  assert.equal((await advanceMiniMax(f.row(), f.io)).kind, "review");
  assert.match(JSON.stringify(f.row().result), /request-number-1/);
});

test("paused production and an invalid shot URL cannot dispatch another paid stage", async () => {
  const f = fixture();
  f.io.canSubmit = false;
  assert.equal((await advanceMiniMax(f.row(), f.io)).kind, "working");
  f.io.canSubmit = true;
  f.io.poll = async () => ({ status: "ready", data: { video: { url: "https://unknown.example/input" } } });
  await assert.rejects(advanceMiniMax(f.row(), f.io), /Unrecognized output/);
  assert.equal(f.posts.length, 0);
});
