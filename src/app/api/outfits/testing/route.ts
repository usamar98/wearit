import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PlatformError, requireUser } from "@/lib/platform/server";
import { checkRequest, fail, privateJson } from "@/lib/outfits/server";
import { catalog, passLooks } from "@/lib/outfits/catalog";
import { draftSchema } from "@/lib/outfits/model";
import {
  changeTesting,
  isTester,
  readTesting,
  requireTester,
  sampleLooks,
  setTesting,
} from "@/lib/outfits/testing";

const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("switch"), enabled: z.boolean() }),
  z.object({ action: z.literal("sample") }),
  z.object({ action: z.literal("pass"), draft: draftSchema }),
]);

export async function POST(r: Request) {
  try {
    checkRequest(r);
    const user = await requireUser();
    if (!isTester(user))
      throw new PlatformError(403, "Testing is unavailable.");
    const input = command.parse(await r.json());
    if (input.action === "switch") {
      if (input.enabled) await readTesting(user);
      await setTesting(user, input.enabled);
      return privateJson({ enabled: input.enabled });
    }
    await requireTester(user);
    const looks =
      input.action === "sample"
        ? sampleLooks()
        : passLooks(input.draft, await catalog());
    if (!looks)
      throw new PlatformError(
        409,
        "Refresh your matches or try a sample pass.",
      );
    const id = randomUUID();
    await changeTesting(user, (state) => {
      // Keep recent tests available for polling, even if the page is reloaded.
      state.passes.unshift({
        id,
        created: new Date().toISOString(),
        sample: input.action === "sample",
        looks,
        previews: [],
      });
      state.passes = state.passes.slice(0, 6);
    });
    return privateJson({ url: "/create?testPass=" + id });
  } catch (e) {
    return fail(e);
  }
}
