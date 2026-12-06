import { z } from "zod";
import { json, member } from "@/lib/wardrobe/server";
import {
  readWatch,
  setWatch,
  stopWatch,
  inbox,
  dismissAlert,
} from "@/lib/watches/server";

const uuid = z.string().uuid();
const action = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("watch"),
    collectionId: uuid,
    targetCents: z.number().int().min(1).max(10000000),
  }),
  z.object({ action: z.literal("stop"), collectionId: uuid }),
  z.object({ action: z.literal("dismiss"), id: uuid }),
]);
export function GET(req: Request) {
  return member(req, async (user) => {
    const id = new URL(req.url).searchParams.get("collectionId");
    return json(
      id === null
        ? { alerts: await inbox(user) }
        : await readWatch(user, uuid.parse(id)),
    );
  });
}
export function POST(req: Request) {
  return member(req, async (user) => {
    const input = action.parse(await req.json());
    if (input.action === "watch")
      await setWatch(user, input.collectionId, input.targetCents);
    if (input.action === "stop") await stopWatch(user, input.collectionId);
    if (input.action === "dismiss") await dismissAlert(user, input.id);
    return json({ ok: true });
  });
}
