import Link from "next/link";
import { brandPlans } from "@/lib/brands/plans";
export function FoundingPackages() {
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
