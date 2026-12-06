import { storeOutfit } from "@/lib/closet/server";
import { json, member } from "@/lib/wardrobe/server";

export const runtime = "nodejs";

export function POST(request: Request) {
  return member(request, async (userId) =>
    json(await storeOutfit(userId, await request.json())),
  );
}
