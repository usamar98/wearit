import { authConfigured, userDb } from "@/lib/platform/server";

// Only expose the session state the public navigation needs.
export async function GET() {
  let signedIn = false;
  if (authConfigured()) {
    const db = await userDb();
    const { data } = await db.auth.getUser();
    signedIn = Boolean(data.user);
  }
  return Response.json({ signedIn }, {
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
