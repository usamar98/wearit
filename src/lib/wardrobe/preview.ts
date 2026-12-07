import type { Metadata } from "next";
import type { Look } from "./rules";

type Kind = "look" | "poll";
type Snapshot = { kind: Kind; looks: Pick<Look, "name" | "resultId">[] };

export function snapshotPreview(
  token: string,
  kind: Kind,
  snapshot: Snapshot | null,
): Metadata {
  const valid = snapshot?.kind === kind && snapshot.looks.length > 0;
  const looks = valid ? snapshot.looks : [];
  const fallback = kind === "poll" ? "Outfit vote" : "Shared look";
  const title = valid
    ? kind === "look"
      ? looks[0].name
      : "Vote on " + looks.map((look) => look.name).join(" or ")
    : fallback;
  const description = valid
    ? kind === "poll"
      ? "Choose your favorite of these shared outfits on WearBrief."
      : "Explore this shared look on WearBrief."
    : "WearBrief outfit sharing.";
  const position = looks.findIndex((look) => Boolean(look.resultId));
  const images =
    position < 0
      ? []
      : [
          {
            url: "/api/shares/" + token + "/image/" + position,
            alt: "Shared fitting for " + looks[position].name,
          },
        ];
  return {
    title,
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "WearBrief",
      images,
      ...(valid
        ? { url: "/" + (kind === "poll" ? "vote" : "share") + "/" + token }
        : {}),
    },
    twitter: {
      card: images.length ? "summary_large_image" : "summary",
      title,
      description,
      images,
    },
  };
}
