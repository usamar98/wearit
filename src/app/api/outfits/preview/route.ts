import { z } from "zod";
import { readForm, readInspiration } from "@/lib/shopping/image";
import { draftSchema } from "@/lib/outfits/model";
import {
  activeTester,
  changeTesting,
  getTestPass,
  readTesting,
  requireTester,
  type TestingJob,
} from "@/lib/outfits/testing";
import { claimTestPreview, sampleGarment } from "@/lib/outfits/test-preview";
import { checkRequest, fail, privateJson, reserve } from "@/lib/outfits/server";
import { adminDb, PlatformError, requireUser } from "@/lib/platform/server";
import { thumbnailData } from "@/lib/wardrobe/thumbnail";
import {
  readFitting,
  submitFitting,
  virtualFittingCostUsd,
} from "@/lib/wardrobe/fal";

export const maxDuration = 60;
export async function POST(r: Request) {
  try {
    checkRequest(r);
    const user = await requireUser(),
      db = adminDb(),
      form = await readForm(r);
    const id = z.uuid().parse(form.get("id")),
      pass = z.uuid().parse(form.get("pass"));
    const tester =
      form.get("testing") === "1" ? await requireTester(user) : null;
    if (!tester && (await activeTester(user)))
      throw new PlatformError(
        409,
        "Use a test pass or return to customer mode for a purchased pass.",
      );
    const test = tester ? getTestPass(await readTesting(tester), pass) : null;
    const order = test
      ? { data: test, error: null }
      : await db
          .from("outfit_passes")
          .select("looks")
          .eq("id", pass)
          .eq("user_id", user.id)
          .eq("status", "paid")
          .eq("live", !!process.env.STRIPE_SECRET_KEY?.includes("_live_"))
          .maybeSingle();
    if (order.error || !order.data)
      throw new PlatformError(403, "A paid Look Pass is required.");
    const apiKey = process.env.FAL_KEY;
    const row = () => db.from("outfit_previews");
    const update = async (
      fields: Partial<Pick<TestingJob, "request_id" | "state">>,
      from: string[],
    ) => {
      if (tester) {
        await changeTesting(tester, (state) => {
          const job = getTestPass(state, pass).previews.find(
            (item) => item.id === id,
          );
          if (!job || !from.includes(job.state)) return;
          if (fields.state === "failed") state.usage.fitting.errors++;
          Object.assign(job, fields);
        });
        return;
      }
      const { error } = await row()
        .update(fields)
        .eq("pass_id", pass)
        .eq("id", id)
        .in("state", from);
      if (error) throw error;
    };
    if (form.get("action") === "delete") {
      await update({ state: "deleted", request_id: null }, ["ready"]);
      return privateJson({ state: "deleted" });
    }
    if (!apiKey) throw new PlatformError(503, "Try-on is unavailable.");
    if (form.get("action") === "poll") {
      const { data: job, error } = test
        ? { data: test.previews.find((item) => item.id === id), error: null }
        : await row()
            .select("request_id,state,started_at")
            .eq("id", id)
            .eq("pass_id", pass)
            .maybeSingle();
      if (error || !job || job.state === "deleted")
        throw new PlatformError(404, "Preview unavailable.");
      if (job.state === "failed") return privateJson({ state: "failed" });
      if (!job.request_id && Date.now() - Date.parse(job.started_at) < 300000)
        return privateJson({ state: "waiting" });
      const result = job.request_id
        ? await readFitting(apiKey, job.request_id)
        : { state: "failed" as const };
      if (result.state === "ready") {
        await update({ state: "ready" }, ["waiting"]);
        return privateJson({
          state: "ready",
          image: "data:image/jpeg;base64," + result.image.toString("base64"),
        });
      }
      if (
        result.state === "expired" ||
        result.state === "failed" ||
        Date.now() - Date.parse(job.started_at) > 3600000
      ) {
        if (job.state === "ready")
          await update({ state: "deleted", request_id: null }, ["ready"]);
        else
          await update({ state: "failed", request_id: null }, [
            "waiting",
            "reserved",
          ]);
        return privateJson({
          state: job.state === "ready" ? "expired" : "failed",
        });
      }
      return privateJson({ state: "waiting" });
    }
    if (form.get("consent") !== "yes")
      throw new PlatformError(400, "Confirm permission to process this photo.");
    const look = draftSchema.parse(
      order.data.looks[
        z.coerce.number().int().min(0).max(2).parse(form.get("look"))
      ],
    );
    const piece =
      look.pieces[
        z.coerce.number().int().min(0).max(7).parse(form.get("piece"))
      ];
    if (
      !piece ||
      piece.owned ||
      !piece.item.fitting ||
      (!test?.sample && !piece.item.image)
    )
      throw new PlatformError(400, "Select a supported garment.");
    const photo = await readInspiration(form.get("photo"));
    const garment = test?.sample
      ? await sampleGarment(piece.item.tile!)
      : await thumbnailData(
          piece.item.image!,
          process.env.TRUSTED_GARMENT_IMAGE_HOSTS,
        );
    if (!garment)
      throw new PlatformError(
        409,
        "The store photo is unavailable. Choose another garment.",
      );
    if (tester) {
      await changeTesting(tester, (state) =>
        claimTestPreview(
          state,
          pass,
          id,
          piece.item.name,
          virtualFittingCostUsd,
        ),
      );
    } else {
      const claim = await db.rpc("outfit_preview_claim", {
        p_user: user.id,
        p_pass: pass,
        p_id: id,
        p_garment: piece.item.name,
      });
      if (claim.error || !claim.data)
        throw new PlatformError(
          409,
          "Check your previews. Both slots may already be in use.",
        );
      try {
        await reserve(r, "fitting", virtualFittingCostUsd, 12);
      } catch (e) {
        await update({ state: "failed" }, ["reserved"]);
        throw e;
      }
    }
    const started = await submitFitting({
      apiKey,
      portrait: "data:image/jpeg;base64," + photo.toString("base64"),
      garment,
      garmentCategory: piece.item.fitting,
    });
    if (started.state === "accepted")
      await update({ state: "waiting", request_id: started.id }, ["reserved"]);
    else if (started.state === "declined")
      await update({ state: "failed" }, ["reserved"]);
    return privateJson({
      state: started.state === "declined" ? "failed" : "waiting",
    });
  } catch (e) {
    return fail(e);
  }
}
