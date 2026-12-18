import { randomUUID } from "node:crypto";
import { Planner } from "@/components/outfits/Planner";
import { Pass } from "@/components/outfits/Pass";
import { sample } from "@/lib/outfits/model";
import { settings } from "@/lib/outfits/server";
import { activeTester } from "@/lib/outfits/testing";
export const metadata = {
  title: "Create an outfit from a photo or occasion",
  alternates: { canonical: "/create" },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  if (q.testPass)
    return <Pass key={q.testPass} id={String(q.testPass)} testing />;
  if (q.pass) return <Pass key={q.pass} id={String(q.pass)} />;
  const testing = !!(await activeTester());
  const demo = /^[0-3]$/.test(q.example || "");
  const initial = sample(demo ? Number(q.example) : 1, randomUUID());
  if (!demo) initial.pieces.forEach((p) => (p.owned = false));
  const mode =
    q.saved || q.resume || q.cancelled
      ? "resume"
      : demo
        ? "result"
        : q.start === "photo"
          ? "photo"
          : "occasion";
  return (
    <Planner
      key={mode + q.example + q.saved + q.piece}
      initial={initial}
      mode={mode}
      config={settings(testing)}
      testing={testing}
      saved={q.saved}
      reuseIndex={q.piece}
    />
  );
}
