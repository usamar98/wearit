import { z } from "zod";
import { verifyOrigin } from "@/lib/platform/server";
import {
  brandError,
  limitBrandWrite,
  readBrandJson,
  requireBrandWorkspace,
  requireBrandWriter,
} from "@/lib/brands/server";
import { demandQuerySchema } from "@/lib/brands/demand";
import {
  demandAvailability,
  demandHistory,
  quoteDemand,
  runDemandResearch,
} from "@/lib/brands/demand-server";

export const runtime = "nodejs";
export const maxDuration = 60;
const json = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "private, no-store" } });
const base = demandQuerySchema.extend({ workspace: z.uuid() });
const action = z.discriminatedUnion("action", [
  base.extend({ action: z.literal("quote") }).strict(),
  base
    .extend({
      action: z.literal("research"),
      requestKey: z.uuid(),
      confirmCredits: z.literal(1),
    })
    .strict(),
]);

export async function GET(request: Request) {
  try {
    const workspace = z
      .uuid()
      .parse(new URL(request.url).searchParams.get("workspace"));
    const context = await requireBrandWorkspace(workspace);
    return json({
      ...demandAvailability(),
      reports: await demandHistory(context.db, workspace),
    });
  } catch (error) {
    return brandError(error);
  }
}
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const input = action.parse(await readBrandJson(request, 4096)),
      query = demandQuerySchema.parse(input);
    if (input.action === "quote") {
      const context = await requireBrandWorkspace(input.workspace);
      return json(await quoteDemand(context.db, input.workspace, query));
    }
    const context = await requireBrandWriter(input.workspace);
    await limitBrandWrite(context.db, input.workspace, context.user.id);
    return json(
      await runDemandResearch(
        context.db,
        input.workspace,
        context.user.id,
        input.requestKey,
        query,
      ),
    );
  } catch (error) {
    return brandError(error);
  }
}
