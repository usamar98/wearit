import { ArrowUpRight } from "lucide-react";
import {
  allocateBudget,
  centsFromInput,
  pieceQuery,
} from "@/lib/acquisition/planning";
import type { OutfitPiece } from "@/lib/event-looks";
import { markets, money, type Category, type Market } from "@/lib/shopping/types";
import styles from "./missing-piece-links.module.css";

const weights: Record<Category, number> = {
  "one-pieces": 45,
  tops: 25,
  bottoms: 25,
  shoes: 25,
  bags: 15,
  accessories: 8,
  unknown: 20,
};

export default function MissingPieceLinks({
  pieces,
  budget,
  market,
}: {
  pieces: readonly OutfitPiece[];
  budget: string;
  market: Market;
}) {
  if (!pieces.length) return null;
  const cents = centsFromInput(budget);
  const currency = markets[market].currency;
  const caps = allocateBudget(
    cents ?? 0,
    0,
    pieces.map((piece) => ({
      name: piece.query,
      weight: weights[piece.category],
    })),
  );

  return (
    <section className={styles.panel} aria-labelledby="shop-missing-title">
      <h2 id="shop-missing-title">Shop your missing pieces</h2>
      {cents === null || cents === 0 ? (
        <p>Enter a positive budget to shop these pieces.</p>
      ) : (
        <>
          <p>
            These Google Shopping searches split your {money(cents, currency)}{" "}
            {currency} budget across the pieces you need. Check the final price
            with tax and delivery at the store.
          </p>
          <ul>
            {caps.map((cap, index) => {
              const piece = pieces[index];
              const query = new URLSearchParams({
                udm: "28",
                gl: market.toLowerCase(),
                hl: "en",
                q: pieceQuery(cap, market),
              });
              return (
                <li key={piece.id}>
                  <span>
                    <strong>{piece.label}</strong>
                    <small>Suggested cap {money(cap.cents, currency)}</small>
                  </span>
                  {cap.cents > 0 && (
                    <a
                      href={"https://www.google.com/search?" + query}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={"Shop " + piece.label + " on Google Shopping"}
                    >
                      Shop on Google <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
