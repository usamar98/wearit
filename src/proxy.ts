import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { retiredApiResponse } from "@/lib/platform/service-routes";
export async function proxy(request: NextRequest) {
  const retirement = retiredApiResponse(request);
  if (retirement) return retirement;
  let response = NextResponse.next({ request });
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
        response = NextResponse.next({ request });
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
