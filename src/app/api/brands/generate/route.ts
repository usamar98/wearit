import { z } from "zod";
import { falBudget } from "@/lib/brands/test-budget";
import { PlatformError, verifyOrigin } from "@/lib/platform/server";
import { inStudio, isUgcModel, studioModels } from "@/lib/brands/fashion-studio";
import {
  brandError,
  readBrandJson,
  requireBrandWorkspace,
} from "@/lib/brands/server";
import { generationRequest } from "@/lib/brands/fal-contract";
import {
  studioInfo,
  submitGeneration,
  refreshWorkspaceJob,
} from "@/lib/brands/fal-service";

export const runtime = "nodejs";
export const maxDuration = 60;
const refresh = z
  .object({
    action: z.literal("refresh"),
    workspaceId: z.uuid(),
    jobId: z.uuid(),
  })
  .strict();
const json = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "private, no-store" } });
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const context = await requireBrandWorkspace(params.get("workspace") ?? "");
    const campaign = z.uuid().nullable().parse(params.get("campaign"));
    const model = z.enum(studioModels).nullable().parse(params.get("model"));
    const source = z.uuid().nullable().parse(params.get("source"));
    const info = await studioInfo(context, campaign ?? undefined, model ?? undefined, source ?? undefined);
    return json({
      ...info,
      quotes: info.quotes.filter(q => inStudio(q.key)),
      jobs: info.jobs.filter(job => inStudio(job.modelKey)),
      testBudget: {
        testing: falBudget().testing,
        ceiling: falBudget().testing ? falBudget().ceiling : 0,
      },
    });
  } catch (error) {
    return brandError(error);
  }
}
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const body = await readBrandJson(request, 8192);
    const followup = refresh.safeParse(body);
    if (followup.success) {
      const context = await requireBrandWorkspace(followup.data.workspaceId);
      return json({
        job: await refreshWorkspaceJob(context, followup.data.jobId),
      });
    }
    const input = generationRequest.parse(body);
    if (!inStudio(input.model) || input.batch) throw new PlatformError(410, "This tool is not available in Fashion Studio.");
    if (input.model === "motion-transfer" && !input.director)
      throw new PlatformError(400, "Confirm the reference clip and frame in AI Fashion Director.");
    if (!input.campaignId) throw new PlatformError(400, "Choose a studio project first.");
    if (isUgcModel(input.model) && !input.creatorConsent)
      throw new PlatformError(400, "Confirm permission to depict this adult creator speaking in your ad.");
    return json({
      job: await submitGeneration(
        await requireBrandWorkspace(input.workspaceId),
        input,
      ),
    });
  } catch (error) {
    return brandError(error);
  }
}
