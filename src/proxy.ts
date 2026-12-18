import { isLocale, localeAge, localeCookie } from "@/lib/i18n/locales";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { retiredApiResponse } from "@/lib/platform/service-routes";
export async function proxy(request: NextRequest) {
  const retirement = retiredApiResponse(request);
  if (retirement) return retirement;
  const locale = request.nextUrl.pathname.slice(1);
  request.headers.delete("x-wearbrief-locale");
  if (isLocale(locale)) request.headers.set("x-wearbrief-locale", locale);
  function next() {
    const result = NextResponse.next({ request });
    if (
      isLocale(locale) &&
      !request.headers.has("next-router-prefetch") &&
      request.headers.get("purpose") !== "prefetch"
    ) {
      result.cookies.set(localeCookie, locale, {
        maxAge: localeAge,
        path: "/",
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
      });
      result.headers.set("Cache-Control", "private, no-store");
    }
    return result;
  }
  let response = next();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    // API handlers verify their own session, webhook signature, or cron secret.
    request.nextUrl.pathname.startsWith("/api/") ||
    !url ||
    !key ||
    !request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"))
  )
    return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const value of values)
          request.cookies.set(value.name, value.value);
        response = next();
        for (const value of values)
          response.cookies.set(value.name, value.value, value.options);
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}
export const config = {
  matcher: [
    "/api/:path*",
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|gif|ico|woff2)$).*)",
  ],
};
