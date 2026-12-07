import { createServerClient } from "@supabase/ssr";
import { sameOrigin } from "./origin";
import { applicationOrigin } from "../seo/environment";
import { createClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export class PlatformError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function authConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
export async function userDb() {
  if (!authConfigured())
    throw new PlatformError(
      503,
      "Account access is awaiting Supabase configuration.",
    );
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll(values) {
          try {
            for (const value of values)
              jar.set(value.name, value.value, value.options);
          } catch {
            // Server components cannot update cookies. The Next.js proxy handles refresh there.
          }
        },
      },
    },
  );
}
export function adminDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new PlatformError(
      503,
      "The secure workspace is awaiting configuration.",
    );
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
export async function requireUser() {
  const db = await userDb();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new PlatformError(401, "Sign in to continue.");
  return data.user;
}
export function errorResponse(error: unknown) {
  const status = error instanceof PlatformError ? error.status : 500;
  return NextResponse.json(
    {
      error:
        error instanceof PlatformError
          ? error.message
          : "The request could not be completed. Please try again.",
    },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}
export function formError(error: unknown, request: Request, path: string) {
  if (
    !request.headers.get("accept")?.includes("text/html") ||
    (error instanceof PlatformError && [401, 403].includes(error.status))
  )
    return errorResponse(error);
  const url = new URL(path, request.url);
  url.searchParams.set(
    "notice",
    error instanceof PlatformError
      ? error.message
      : "We could not complete this request. Please try again.",
  );
  return NextResponse.redirect(url, 303);
}
export function appUrl(path: string) {
  const base =
    applicationOrigin() ||
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");
  if (!base)
    throw new PlatformError(
      503,
      "The application URL is awaiting configuration.",
    );
  return new URL(path, base);
}
export function verifyOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && !sameOrigin(request))
    throw new PlatformError(403, "This form must be submitted from WearBrief.");
}
type VerifiedAccount = Pick<User, "app_metadata" | "email_confirmed_at" | "is_anonymous">;

function hasOperatorGrant(user: VerifiedAccount, key: "wearbrief_admin" | "wearbrief_test_access") {
  return Boolean(user.email_confirmed_at) && !user.is_anonymous && user.app_metadata?.[key] === true;
}

export function hasTestAccess(user: VerifiedAccount) {
  return hasOperatorGrant(user, "wearbrief_test_access");
}

export function isAdmin(user: VerifiedAccount & Pick<User, "id">) {
  return hasOperatorGrant(user, "wearbrief_admin") || (process.env.ADMIN_USER_IDS || "")
    .split(",")
    .map((item) => item.trim())
    .includes(user.id);
}
