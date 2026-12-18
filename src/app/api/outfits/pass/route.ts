import { z } from "zod";
import {
  activeTester,
  getTestPass,
  readTesting,
  requireTester,
} from "@/lib/outfits/testing";
import { catalog, passLooks, tryable } from "@/lib/outfits/catalog";
import { draftSchema } from "@/lib/outfits/model";
import { passApp, passCents } from "@/lib/outfits/payment";
import {
  checkRequest,
  fail,
  privateJson,
  settings,
} from "@/lib/outfits/server";
import {
  adminDb,
  appUrl,
  PlatformError,
  requireUser,
} from "@/lib/platform/server";
import { customerFor, stripeClient } from "@/lib/platform/billing";
import { thumbnailData } from "@/lib/wardrobe/thumbnail";
import { virtualFittingCostUsd } from "@/lib/wardrobe/fal";
const live = () => !!process.env.STRIPE_SECRET_KEY?.includes("_live_");

export async function GET(r: Request) {
  try {
    const user = await requireUser();
    const params = new URL(r.url).searchParams;
    const id = z.uuid().parse(params.get("id"));
    if (params.get("testing") === "1") {
      const state = await readTesting(await requireTester(user));
      const pass = getTestPass(state, id);
      return privateJson({
        status: "testing",
        looks: pass.looks,
        sample: pass.sample,
        fitting: !!process.env.FAL_KEY,
        previews: pass.previews
          .filter((p) => p.state !== "failed")
          .map(({ id, garment, started_at, state }) => ({
            id,
            garment,
            started_at,
            state,
          })),
      });
    }
    const { data, error } = await adminDb()
      .from("outfit_passes")
      .select("status,looks")
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("live", live())
      .maybeSingle();
    if (error || !data) throw new PlatformError(404, "Pass not found.");
    if (data.status !== "paid") return privateJson({ status: data.status });
    const previews = await adminDb()
      .from("outfit_previews")
      .select("id,state,garment,started_at")
      .eq("pass_id", id)
      .neq("state", "failed");
    if (previews.error) throw previews.error;
    return privateJson({
      status: data.status,
      looks: data.looks,
      previews: previews.data,
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(r: Request) {
  try {
    checkRequest(r);
    const user = await requireUser();
    if (await activeTester(user))
      throw new PlatformError(
        409,
        "Stripe checkout is disabled in admin testing. Refresh to open a free test pass.",
      );
    if (!settings().pass)
      throw new PlatformError(503, "Pass checkout is unavailable.");
    const draft = draftSchema.parse((await r.json()).draft);
    const id = draft.id;
    if (draft.date && draft.date < new Date().toISOString().slice(0, 10))
      throw new PlatformError(400, "Update your event date.");
    const db = adminDb(),
      stripe = stripeClient();
    const previous = await db
      .from("outfit_passes")
      .select("id,status,session_id")
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("live", live())
      .maybeSingle();
    if (previous.error) throw previous.error;
    if (previous.data?.status === "paid")
      return privateJson({ url: appUrl("/create?pass=" + id).href });
    // Avoid starting a sale when today's preview allowance is already exhausted.
    const meter = await db
      .from("outfit_meter")
      .select("reserved_usd")
      .eq("day", new Date().toISOString().slice(0, 10))
      .eq("bucket", "total")
      .maybeSingle();
    if (
      meter.error ||
      Number(meter.data?.reserved_usd ?? 0) + 2 * virtualFittingCostUsd >
        Number(process.env.OUTFIT_DAILY_BUDGET_USD)
    )
      throw new PlatformError(
        503,
        "Today’s preview allowance is full. Your free look is still available.",
      );
    const looks = passLooks(draft, await catalog());
    if (!looks)
      throw new PlatformError(
        409,
        "There aren’t two more eligible outfits at these prices. Refresh your matches.",
      );
    if (previous.data?.session_id) {
      const session = await stripe.checkout.sessions.retrieve(
        previous.data.session_id,
      );
      if (session.status === "open" && session.url)
        return privateJson({ url: session.url });
      throw new PlatformError(
        409,
        "Checkout closed. Check your saved passes before starting another search.",
      );
    }
    const images = [
      ...new Set(
        looks.flatMap((d) =>
          d.pieces
            .filter((p) => !p.owned && tryable(p.item))
            .map((p) => p.item.image!),
        ),
      ),
    ];
    for (let i = 0; i < images.length; i += 3) {
      const available = await Promise.all(
        images
          .slice(i, i + 3)
          .map((image) =>
            thumbnailData(image, process.env.TRUSTED_GARMENT_IMAGE_HOSTS),
          ),
      );
      if (available.some((x) => !x))
        throw new PlatformError(
          409,
          "A garment is unavailable for preview. No payment has been taken.",
        );
    }
    const customer = await customerFor(user, true);
    if (!customer) throw new PlatformError(503, "Could not open billing.");
    if (!previous.data) {
      const { error } = await db
        .from("outfit_passes")
        .insert({ id, customer, user_id: user.id, looks, live: live() });
      if (error)
        throw new PlatformError(
          409,
          "Checkout already started. Reopen this look.",
        );
    }
    const metadata = { app: passApp, user_id: user.id, pass_id: id };
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer,
        client_reference_id: user.id,
        metadata,
        payment_intent_data: { metadata },
        allowed_payment_method_types: ["card"],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: passCents,
              product_data: {
                name: "WearBrief Look Pass",
                description:
                  "Two additional looks and two garment previews for one occasion. One-time payment.",
              },
            },
          },
        ],
        automatic_tax: { enabled: process.env.STRIPE_AUTOMATIC_TAX === "true" },
        customer_update: { address: "auto" },
        success_url: appUrl("/create?pass=" + id).href,
        cancel_url: appUrl("/create?cancelled=1").href,
      },
      { idempotencyKey: "wearbrief:pass:" + id },
    );
    if (!session.url) throw new PlatformError(409, "This checkout has closed.");
    const write = await db
      .from("outfit_passes")
      .update({ session_id: session.id })
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("status", "pending")
      .select("id")
      .single();
    if (write.error) throw write.error;
    return privateJson({ url: session.url });
  } catch (e) {
    return fail(e);
  }
}
