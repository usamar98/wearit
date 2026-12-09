import { z } from "zod";
import type { BrandJob } from "./credits";
import { acceptedId, outputLocation } from "./fal-transport";
import { miniMaxComposeEndpoint, miniMaxComposeInput, miniMaxEndpoint, miniMaxShotInput, planMiniMaxAd } from "./minimax-ad";

export type QueueOutput = { status: "waiting" } | { status: "unbilled" } | { status: "ready"; data: unknown };

const requestId = z.string().regex(/^[a-zA-Z0-9_-]{8,128}$/);
const progressSchema = z.object({
  // Only provider request IDs are persisted. Short-lived media and private source URLs are resolved on demand.
  completedShots: z.array(requestId).max(2),
  active: z.discriminatedUnion("phase", [
    z.object({ phase: z.literal("waiting"), requestId }),
    z.object({ phase: z.literal("submitting"), started: z.number() }),
    z.object({ phase: z.literal("hold"), reason: z.string(), requestId: requestId.optional() }),
  ]),
});
type Progress = z.infer<typeof progressSchema>;
type WorkflowIO = {
  poll: (endpoint: string, id: string) => Promise<QueueOutput>;
  save: (expected: BrandJob, result: Record<string, unknown>) => Promise<BrandJob | null>;
  latest: () => Promise<BrandJob>;
  now: number;
} & ({ settleOnly: true } | {
  result: (endpoint: string, id: string) => Promise<unknown>;
  submit: (endpoint: string, body: object) => Promise<string>;
  source: () => Promise<string>;
  canSubmit: boolean;
});
type Next = { kind: "working"; job: BrandJob } | { kind: "failed"; job: BrandJob } | { kind: "review"; job: BrandJob }
  | { kind: "ready"; data: unknown; requestIds: string[] };

export async function advanceMiniMax(job: BrandJob, io: WorkflowIO): Promise<Next> {
  const plan = planMiniMaxAd(Number(job.payload.durationSeconds));
  const progress = job.result.miniMax ? progressSchema.parse(job.result.miniMax) : {
    completedShots: [], active: { phase: "waiting" as const, requestId: acceptedId(job.provider_request_id) },
  };
  const index = progress.completedShots.length;
  const assemble = index === plan.shotSeconds.length;
  if (index > plan.shotSeconds.length) throw new Error("Invalid render stage.");

  async function hold(expected: BrandJob, completedShots: string[], reason: string, requestId?: string): Promise<Next> {
    const next = await io.save(expected, { miniMax: { completedShots, active: { phase: "hold", reason, requestId } }, message: reason });
    return next ? { kind: "review", job: next } : { kind: "working", job: await io.latest() };
  }
  if (progress.active.phase === "hold") return { kind: "review", job };
  if (progress.active.phase === "submitting") {
    if (io.now - progress.active.started > 5 * 60_000) {
      return hold(job, progress.completedShots, "A provider acknowledgement is missing. The existing requests and reservation are held for review.");
    }
    return { kind: "working", job };
  }
  const activeId = progress.active.requestId;
  const current = await io.poll(assemble ? miniMaxComposeEndpoint : miniMaxEndpoint, activeId);
  if (current.status === "waiting") {
    if (io.now - Date.parse(job.created_at) >= 24 * 3600_000) {
      return hold(job, progress.completedShots, "The render is overdue. Provider requests and the reservation are retained for review.", activeId);
    }
    return { kind: "working", job };
  }
  if (current.status === "unbilled") {
    if (!index) return { kind: "failed", job };
    return hold(job, progress.completedShots, "An earlier shot completed before this stage failed. Reserved spend is held for reconciliation.", activeId);
  }
  if (assemble) {
    const data = z.object({ video_url: z.string() }).parse(current.data);
    return { kind: "ready", data: { video: { url: data.video_url } }, requestIds: [...progress.completedShots, activeId] };
  }

  const completedShots = [...progress.completedShots, activeId];
  if ("settleOnly" in io) {
    return hold(job, completedShots, "A previously submitted shot finished after campaign generation closed. Review the recorded requests and reservation.");
  }
  const clipUrl = outputLocation(current.data, true).href;
  const stage = completedShots.length;
  const nextIsAssembly = stage === plan.shotSeconds.length;
  // A pause after reservation must stop any further billable submissions.
  if (!io.canSubmit) {
    if (io.now - Date.parse(job.created_at) >= 24 * 3600_000) {
      return hold(job, completedShots, "Rendering was paused before the next stage. Completed shots and the reservation are held for review.");
    }
    return { kind: "working", job };
  }
  const nextBody = nextIsAssembly
    ? miniMaxComposeInput(plan.shotSeconds, [
      ...await Promise.all(progress.completedShots.map(async id => outputLocation(await io.result(miniMaxEndpoint, id), true).href)),
      clipUrl,
    ])
    : miniMaxShotInput({
      productName: String(job.payload.title), adPrompt: String(job.payload.adPrompt), imageUrl: await io.source(),
      campaignDirection: typeof job.payload.videoDirection === "string" ? job.payload.videoDirection : undefined,
      index: stage, shotCount: plan.shotSeconds.length, durationSeconds: plan.shotSeconds[stage],
    });
  const label = nextIsAssembly ? "Assembling the final ad." : `Rendering shot ${stage+1} of ${plan.shotSeconds.length}.`;
  // A concurrent refresh or cron worker must acquire the persistent stage BEFORE making a paid POST.
  const claimed = await io.save(job, { miniMax: { completedShots, active: { phase: "submitting", started: io.now } }, message: label });
  if (!claimed) return { kind: "working", job: await io.latest() };
  let nextId: string;
  try {
    nextId = acceptedId(await io.submit(nextIsAssembly ? miniMaxComposeEndpoint : miniMaxEndpoint, nextBody));
  } catch {
    return hold(claimed, completedShots, "The provider did not acknowledge the next stage. Completed shots and reserved spend are held for review.");
  }
  const nextProgress: Progress = { completedShots, active: { phase: "waiting", requestId: nextId } };
  const result = { miniMax: nextProgress, message: label };
  // Retrying only the database acknowledgement cannot create another provider request.
  const saved = await io.save(claimed, result).catch(() => io.save(claimed, result));
  return { kind: "working", job: saved ?? await io.latest() };
}
