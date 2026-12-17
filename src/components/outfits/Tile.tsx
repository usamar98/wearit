import { Shirt } from "lucide-react";
import type { Product } from "@/lib/outfits/model";
export function Tile({ item }: { item: Product }) {
  const tile = item.tile;
  return (
    <span className="wb-tile" aria-hidden>
      {tile !== undefined ? (
        <span
          style={{
            backgroundPosition:
              ((tile % 4) * 100) / 3 +
              "% " +
              (Math.floor(tile / 4) * 100) / 3 +
              "%",
          }}
        />
      ) : item.image ? (
        // External catalog images are allowlisted on the server and loaded without referrers.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.image}
          referrerPolicy="no-referrer"
          loading="lazy"
          alt=""
        />
      ) : (
        <Shirt />
      )}
    </span>
  );
}
