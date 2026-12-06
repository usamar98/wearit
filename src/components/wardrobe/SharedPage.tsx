import { notFound } from "next/navigation";
import { adminDb } from "@/lib/platform/server";
import { publicShare } from "@/lib/wardrobe/shares";
import { RoomError } from "@/lib/wardrobe/server";
import PublicLook from "./PublicLook";
import "./wardrobe.css";
export default async function SharedPage({
  token,
  kind,
}: {
  token: string;
  kind: "look" | "poll";
}) {
  let data;
  try {
    data = await publicShare(token);
  } catch (error) {
    if (error instanceof RoomError && error.status === 404) notFound();
    return (
      <section className="page-shell room-page">
        <h1>Shared look unavailable.</h1>
        <p>This page cannot be loaded right now. Please check again later.</p>
      </section>
    );
  }
  if (data.kind !== kind) notFound();
  await adminDb()
    .from("usage_events")
    .insert({ event_type: "share_visit", source: "share" });
  return <PublicLook initial={data} token={token} />;
}
