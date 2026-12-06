import { addGarment, garmentPhoto, removeGarment } from "@/lib/closet/server";
import { readCloset } from "@/lib/closet/library";
import { uuid } from "@/lib/wardrobe/rules";
import { member, json } from "@/lib/wardrobe/server";

export const runtime = "nodejs";

export function GET(request: Request) {
  return member(request, async (userId) => {
    const params = new URL(request.url).searchParams;
    if (params.get("media") === "photo")
      return garmentPhoto(userId, uuid.parse(params.get("id")));
    return json({ garments: (await readCloset(userId)).garments });
  });
}
export function POST(request: Request) {
  return member(request, async (userId) =>
    json({ garment: await addGarment(userId, request) }),
  );
}
export function DELETE(request: Request) {
  return member(request, async (userId) => {
    const id = uuid.parse(new URL(request.url).searchParams.get("id"));
    await removeGarment(userId, id);
    return json({ ok: true });
  });
}
