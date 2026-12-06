import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { memberGrowth } from "@/lib/growth/server";
import {
  appUrl,
  userDb,
  verifyOrigin,
  PlatformError,
  errorResponse,
} from "@/lib/platform/server";
function target(value: unknown) {
  return typeof value === "string" && /^\/(?!\/)[\w/?=&%.-]*$/.test(value)
    ? value
    : "/account";
}
function go(path: string, notice?: string) {
  const url = appUrl(path);
  if (notice) url.searchParams.set("notice", notice);
  return NextResponse.redirect(url, 303);
}
type Params = { params: Promise<{ action: string }> };
export async function POST(request: NextRequest, { params }: Params) {
  try {
    verifyOrigin(request);
    const { action } = await params,
      db = await userDb(),
      form = await request.formData();
    if (action === "logout") {
      const { error } = await db.auth.signOut();
      if (error) throw error;
      return go("/");
    }
    const signup = action === "signup",
      reset = action === "reset";
    if (action !== "login" && !signup && !reset)
      throw new PlatformError(404, "Unknown account action.");
    const input = z
      .object({
        email: z.email().max(254),
        password: reset
          ? z.string()
          : z
              .string()
              .min(signup ? 10 : 1)
              .max(128),
      })
      .safeParse({
        email: String(form.get("email") || "").trim(),
        password: String(form.get("password") || ""),
      });
    const next = target(form.get("next"));
    const formPath = `${signup ? "/signup" : "/login"}?next=${encodeURIComponent(next)}${reset ? "&mode=reset" : ""}`;
    if (!input.success)
      return go(formPath, "Check your email address and password.");
    if (reset) {
      const callback = appUrl("/auth/callback");
      callback.searchParams.set("next", "/account/settings");
      const { error } = await db.auth.resetPasswordForEmail(input.data.email, {
        redirectTo: callback.href,
      });
      return go(
        formPath,
        error
          ? "Reset emails are temporarily unavailable."
          : "If an account exists, a reset link is on its way.",
      );
    }
    if (signup) {
      if (form.get("adult") !== "yes")
        return go(
          formPath,
          "Confirm that you are at least 18 to create an account.",
        );
      const callback = appUrl("/auth/callback");
      callback.searchParams.set("next", next);
      const { data, error } = await db.auth.signUp({
        ...input.data,
        options: {
          emailRedirectTo: callback.href,
          data: {
            adult_acknowledged: true,
          },
        },
      });
      if (error)
        return go(
          formPath,
          "We could not create an account with these details. Check your email or try signing in.",
        );
      if (data.user?.identities?.length && data.user.id)
        await memberGrowth("registration", data.user.id, data.user.id);
      return data.session
        ? go(next)
        : go(formPath, "Check your inbox for a confirmation link.");
    }
    const { error } = await db.auth.signInWithPassword(input.data);
    return error
      ? go(
          formPath,
          "Check your email and password, and confirm your email before signing in.",
        )
      : go(next);
  } catch (error) {
    return errorResponse(error);
  }
}
export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { action } = await params;
    if (action !== "callback" && action !== "confirm")
      throw new PlatformError(404, "Unknown sign-in link.");
    const db = await userDb(),
      query = request.nextUrl.searchParams,
      code = query.get("code"),
      token = query.get("token_hash");
    const type = z
      .enum([
        "signup",
        "recovery",
        "email",
        "email_change",
        "invite",
        "magiclink",
      ])
      .safeParse(query.get("type"));
    const result = code
      ? await db.auth.exchangeCodeForSession(code)
      : token && type.success
        ? await db.auth.verifyOtp({ token_hash: token, type: type.data })
        : null;
    return !result || result.error
      ? go(
          "/login",
          "This sign-in link could not be verified. Request a new link.",
        )
      : go(target(query.get("next")));
  } catch (error) {
    return errorResponse(error);
  }
}
