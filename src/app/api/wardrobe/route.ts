import { member, json, itemOffer } from "@/lib/wardrobe/server";
import { changeLibrary, library, libraryAction } from "@/lib/wardrobe/library";
import { uuid } from "@/lib/wardrobe/rules";
export async function GET(request: Request) {
  return member(request, async (user) => {
    const offer = new URL(request.url).searchParams.get("offer");
    return json(
      offer
        ? { product: await itemOffer(user, uuid.parse(offer)) }
        : await library(user),
    );
  });
}
export async function POST(request: Request) {
  return member(request, async (user) =>
    json(await changeLibrary(user, libraryAction.parse(await request.json()))),
  );
}
