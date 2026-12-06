import { adminDb } from "@/lib/platform/server";
import { createShare, shareInput } from "@/lib/wardrobe/shares";
import { check, json, member } from "@/lib/wardrobe/server";
import { uuid } from "@/lib/wardrobe/rules";
export async function POST(request: Request) {
  return member(request, async (user) =>
    json(await createShare(user, shareInput.parse(await request.json()))),
  );
}
export async function DELETE(request: Request) {
  return member(request, async (user) => {
    const id = uuid.parse(new URL(request.url).searchParams.get("id"));
    check(
      (
        await adminDb()
          .from("share_links")
          .update({ revoked: true })
          .eq("id", id)
          .eq("user_id", user)
      ).error,
    );
    return json({ ok: true });
  });
}
