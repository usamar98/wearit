import Link from "next/link";
import { brandPlans } from "@/lib/brands/plans";
import { studioQuotes } from "@/lib/brands/fal-registry";
export function FoundingPackages() {
  const quotes = studioQuotes(process.env);
  const standard = quotes.find((q) => q.key === "standard")?.credits;
  const film = quotes.find((q) => q.key === "video-standard")?.credits;
  return (
    <div className="brand-prices">
      {brandPlans().map((p, i) => (
        <article key={p.id}>
          <h3>{p.name}</h3>
          <p className="brand-price">
            {new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: "USD",
              maximumFractionDigits: p.cents % 100 === 0 ? 0 : 2,
            }).format(p.cents / 100)}
          </p>
          <p>One payment · 365 days of access</p>
          <ul>
            <li>{p.generation} generation credits</li>
            <li>{p.research.toLocaleString("en-US")} research credits</li>
            {standard && (
              <li>
                Up to {Math.floor(p.generation / standard)} standard photos if
                all generation credits go to photos
              </li>
            )}
            {i > 0 && film && (
              <li>
                Or up to {Math.floor(p.generation / film)} standard five-second
                clips if all go to video
              </li>
            )}
            <li>
              Up to {p.workspaceLimit} brand workspace
              {p.workspaceLimit === 1 ? "" : "s"}
            </li>
            <li>
              {
                [
                  "Photography, static ads and editor",
                  "Advanced photography, video and carousels",
                  "Premium models and batch photography",
                ][i]
              }
            </li>
          </ul>
          <Link className="brand-plain" href="/brands/billing">
            View package in workspace <span aria-hidden="true">↗</span>
          </Link>
        </article>
      ))}
    </div>
  );
}
