import { createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { adminDb } from "@/lib/platform/server";
import { digest, publicShare } from "@/lib/wardrobe/shares";
import {
  check,
  ensureOrigin,
  failure,
  json,
  RoomError,
} from "@/lib/wardrobe/server";
import { uuid } from "@/lib/wardrobe/rules";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    ensureOrigin(request);
    const { token } = await params;
    if (!/^[\w-]{43}$/.test(token))
      throw new RoomError("Voting unavailable.", 404);
    const secret = process.env.CRON_SECRET;
    if (!secret) throw new RoomError("Voting is awaiting setup.", 503);
    const hash = (s: string) =>
      createHmac("sha256", secret).update(s).digest("hex");
    const choice = uuid.parse((await request.json()).option);
    const jar = await cookies();
    const existing = jar.get("wearit-voter")?.value;
    const voter =
      existing && /^[a-f0-9]{48}$/.test(existing)
        ? existing
        : randomBytes(24).toString("hex");
    const network = process.env.VERCEL
      ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim()
      : "local";
    const record = await adminDb().rpc("wardrobe_vote", {
      link_hash: digest(token),
      choice,
      voter: hash(token + ":" + voter),
      network: hash("network:" + (network || "unknown")),
    });
    check(record.error);
    if (record.data)
      await adminDb()
        .from("usage_events")
        .insert({ event_type: "vote", source: "share" });
    jar.set("wearit-voter", voter, {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(request.url).protocol === "https:",
      maxAge: 60 * 60 * 24 * 90,
      path: "/",
    });
    return json({ ...(await publicShare(token)), recorded: record.data });
  } catch (error) {
    return failure(error);
  }
}
