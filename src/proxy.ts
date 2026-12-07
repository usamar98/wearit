import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const rawSource =
    request.nextUrl.searchParams.get("utm_source") ||
    request.nextUrl.searchParams.get("ref");
  const referral =
    rawSource && /^[a-zA-Z0-9_-]{1,80}$/.test(rawSource) ? rawSource : null;
  function finish() {
    if (
      process.env.NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED === "true" &&
      request.cookies.get("wearit_measure")?.value === "yes" &&
      request.headers.get("sec-gpc") !== "1" &&
      request.headers.get("dnt") !== "1" &&
      referral &&
      !request.cookies.has("wearit_referral")
    )
      response.cookies.set("wearit_referral", referral, {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    return response;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    // The status route verifies the user and can refresh its own cookies.
    request.nextUrl.pathname === "/api/auth/status" ||
    !url ||
    !key ||
    !request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"))
  )
    return finish();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const value of values)
          request.cookies.set(value.name, value.value);
        response = NextResponse.next({ request });
        for (const value of values)
          response.cookies.set(value.name, value.value, value.options);
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  if (
    request.nextUrl.pathname === "/brands" &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      const destination = request.nextUrl.clone();
      destination.pathname = "/brands/dashboard";
      const redirect = NextResponse.redirect(destination);
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      redirect.headers.set("Cache-Control", "private, no-store");
      response = redirect;
    }
  } else {
    await supabase.auth.getClaims();
  }
  return finish();
}
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/billing/webhook|.*\\.(?:svg|png|jpg|jpeg|webp|gif|ico|woff2)$).*)",
  ],
};
