import { member, json } from "@/lib/wardrobe/server";
import { startSchema } from "@/lib/wardrobe/rules";
import { startJob, history } from "@/lib/wardrobe/jobs";
export const maxDuration = 45;
export async function POST(request: Request) {
  return member(request, async (user) =>
    json(await startJob(user, startSchema.parse(await request.json()))),
  );
}
export async function GET(request: Request) {
  return member(request, async (user) => json({ jobs: await history(user) }));
}
