import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { safeNext } from "@/lib/platform/auth-navigation";
import { memberGrowth } from "@/lib/growth/server";
import {
  appUrl,
  userDb,
  verifyOrigin,
  PlatformError,
  errorResponse,
} from "@/lib/platform/server";
const oauthCookie = "wearit_google_return";
const oauthPath = "/auth/callback";

function privateRedirect(url: URL | string) {
  return NextResponse.redirect(url, {
    status: 303,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function go(path: string, notice?: string) {
  const url = appUrl(path);
  if (notice) url.searchParams.set("notice", notice);
  return privateRedirect(url);
}

async function googleSignIn(request: NextRequest, form: FormData) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const entry = request.nextUrl.searchParams.get("entry") === "signup" ? "/signup" : "/login";
  const returnToForm = entry + "?next=" + encodeURIComponent(next);
  if (form.get("adult") !== "yes") {
    return go(returnToForm, "Confirm that you are at least 18 to continue with Google.");
  }
  try {
    const db = await userDb();
    const settings = await fetch(new URL("/auth/v1/settings", process.env.NEXT_PUBLIC_SUPABASE_URL), {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!settings.ok || (await settings.json()).external?.google !== true) {
      return go(returnToForm, "Google sign-in is currently unavailable. You can continue with email.");
    }
    const callback = appUrl(oauthPath);
    const { data, error } = await db.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.href, skipBrowserRedirect: true },
    });
    if (error || !data.url) {
      return go(returnToForm, "Google sign-in could not be started. Please try again.");
    }
    const intent = new URLSearchParams({ entry, next }).toString();
    (await cookies()).set(oauthCookie, intent, {
      path: oauthPath,
      httpOnly: true,
      sameSite: "lax",
      secure: callback.protocol === "https:",
      maxAge: 600,
    });
    return privateRedirect(data.url);
  } catch {
    return go(returnToForm, "Google sign-in is currently unavailable. Please try again later.");
  }
}

type Params = { params: Promise<{ action: string }> };
export async function POST(request: NextRequest, { params }: Params) {
  try {
    verifyOrigin(request);
    const { action } = await params;
    const form = await request.formData();
    if (action === "google") return await googleSignIn(request, form);
    const db = await userDb();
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
    const next = safeNext(form.get("next"));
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
    const query = request.nextUrl.searchParams,
      code = query.get("code"),
      token = query.get("token_hash");
    const jar = await cookies();
    const intent = action === "callback" && !query.has("next") && !token
      ? jar.get(oauthCookie)?.value
      : undefined;
    const saved = new URLSearchParams(intent);
    const entry = saved.get("entry") === "/signup" ? "/signup" : "/login";
    const next = safeNext(intent ? saved.get("next") : query.get("next"));
    const returnToForm = entry + "?next=" + encodeURIComponent(next);
    if (intent) jar.set(oauthCookie, "", { path: oauthPath, maxAge: 0 });
    if (query.has("error") || query.has("error_code")) {
      return go(returnToForm, "Sign-in was not completed. You can try again or continue with email.");
    }
    const db = await userDb();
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
    if (!result || result.error) {
      return go(returnToForm, "This sign-in link could not be verified. Please try again.");
    }
    const user = result.data.user;
    if (intent && user && !user.user_metadata.adult_acknowledged) {
      const { error } = await db.auth.updateUser({ data: { adult_acknowledged: true } });
      if (error) {
        await db.auth.signOut({ scope: "local" });
        return go(returnToForm, "We could not finish setting up your account. Please try again.");
      }
      await memberGrowth("registration", user.id, user.id);
    }
    return go(next);
  } catch (error) {
    return errorResponse(error);
  }
}
