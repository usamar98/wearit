import { NextResponse } from "next/server";
import { clearTesting, isTester } from "@/lib/outfits/testing";
import { z } from "zod";
import {
  adminDb,
  userDb,
  appUrl,
  requireUser,
  verifyOrigin,
  formError,
  PlatformError,
} from "@/lib/platform/server";
import { customerFor, stripeClient } from "@/lib/platform/billing";
async function purgeFolder(prefix: string) {
  const bucket = adminDb().storage.from("wearit-private");
  for (;;) {
    const { data, error } = await bucket.list(prefix, { limit: 100 });
    if (error) throw error;
    if (!data?.length) return;
    const files: string[] = [];
    for (const row of data) {
      const path = `${prefix}/${row.name}`;
      if (row.id) files.push(path);
      else await purgeFolder(path);
    }
    if (files.length) {
      const { error } = await bucket.remove(files);
      if (error) throw error;
    }
  }
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  try {
    verifyOrigin(request);
    const user = await requireUser(),
      db = await userDb(),
      { action } = await params,
      form = await request.formData();
    let message: string;
    if (action === "profile") {
      const name = z.string().trim().max(80).safeParse(form.get("name"));
      if (!name.success)
        throw new PlatformError(400, "Use a name of 80 characters or less.");
      const { error } = await adminDb()
        .from("profiles")
        .update({ display_name: name.data })
        .eq("user_id", user.id);
      if (error) throw error;
      message = "Profile saved.";
    } else if (action === "password") {
      const password = z
        .string()
        .min(10)
        .max(128)
        .safeParse(form.get("password"));
      if (!password.success)
        throw new PlatformError(
          400,
          "Use a password between 10 and 128 characters.",
        );
      const { error } = await db.auth.updateUser({ password: password.data });
      if (error)
        throw new PlatformError(
          400,
          "Request a fresh password reset email and try again.",
        );
      message = "Password updated.";
    } else if (action === "delete") {
      if (form.get("confirm") !== "DELETE" || !user.email)
        throw new PlatformError(
          400,
          "Type DELETE to confirm account deletion.",
        );
      const password = String(form.get("password") || "");
      const auth = await db.auth.signInWithPassword({
        email: user.email,
        password,
      });
      if (auth.error || auth.data.user?.id !== user.id)
        throw new PlatformError(403, "The current password is incorrect.");
      const plan = await adminDb().rpc("brand_plan_account_exit", {
        p_user: user.id,
      });
      const closure = z
        .object({ strategy: z.enum(["consumer", "review"]), id: z.uuid() })
        .safeParse(plan.data);
      if (plan.error || !closure.success)
        throw new PlatformError(
          503,
          "Account deletion is temporarily unavailable. Please try again later.",
        );
      if (closure.data.strategy === "review") {
        const location = appUrl("/account/settings");
        location.searchParams.set(
          "notice",
          "Your business account erasure request has been recorded. Keep your reference on this page.",
        );
        return NextResponse.redirect(location, 303);
      }
      const customer = await customerFor(user, false);
      if (customer) {
        const stripe = stripeClient();
        for await (const session of stripe.checkout.sessions.list({
          customer,
          status: "open",
        })) {
          if (session.metadata?.app === "wearit")
            await stripe.checkout.sessions.expire(session.id);
        }
        for await (const sub of stripe.subscriptions.list({
          customer,
          status: "all",
        })) {
          if (
            sub.metadata.app === "wearit" &&
            !["canceled", "incomplete_expired"].includes(sub.status)
          )
            await stripe.subscriptions.cancel(sub.id);
        }
      }
      await purgeFolder(user.id);
      if (isTester(user)) await clearTesting(user);
      const logout = await db.auth.signOut({ scope: "global" });
      if (logout.error) throw logout.error;
      const { error } = await adminDb().auth.admin.deleteUser(user.id);
      if (error)
        throw new PlatformError(
          503,
          "Account deletion was interrupted. Sign in and retry.",
        );
      return NextResponse.redirect(appUrl("/"), 303);
    } else throw new PlatformError(404, "Unknown account action.");
    const url = appUrl("/account/settings");
    url.searchParams.set("notice", message);
    return NextResponse.redirect(url, 303);
  } catch (error) {
    return formError(error, request, "/account/settings");
  }
}
