import { z } from "zod";
import { falBudget } from "@/lib/brands/test-budget";
import { verifyOrigin } from "@/lib/platform/server";
import {
  brandError,
  readBrandJson,
  requireBrandWorkspace,
} from "@/lib/brands/server";
import { generationRequest, modelKeys } from "@/lib/brands/fal-contract";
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
    const model = z.enum(modelKeys).nullable().parse(params.get("model"));
    const source = z.uuid().nullable().parse(params.get("source"));
    return json({
      ...(await studioInfo(context, campaign ?? undefined, model ?? undefined, source ?? undefined)),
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
