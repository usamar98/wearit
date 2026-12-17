import { z } from "zod";
import { draftSchema } from "@/lib/outfits/model";
import { checkRequest, fail, privateJson } from "@/lib/outfits/server";
import { adminDb, requireUser } from "@/lib/platform/server";

export async function GET() {
  try {
    const user = await requireUser();
    const db = adminDb();
    const { data, error } = await db
      .from("outfit_saves")
      .select("draft")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    const passes = await db
      .from("outfit_passes")
      .select("id,paid_at")
      .eq("user_id", user.id)
      .eq("status", "paid")
      .eq("live", !!process.env.STRIPE_SECRET_KEY?.includes("_live_"))
      .order("paid_at", { ascending: false });
    if (passes.error) throw passes.error;
    return privateJson({
      looks: data.map((x) => x.draft),
      passes: passes.data,
    });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(r: Request) {
  try {
    checkRequest(r);
    const user = await requireUser();
    const input = await r.json(),
      db = adminDb().from("outfit_saves");
    if (input.remove) {
      const { error } = await db
        .delete()
        .eq("user_id", user.id)
        .eq("id", z.uuid().parse(input.remove));
      if (error) throw error;
    } else {
      const draft = draftSchema.parse(input.draft);
      const { error } = await db.upsert({
        user_id: user.id,
        id: draft.id,
        draft,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    }
    return privateJson({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
