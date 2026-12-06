import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  Camera,
  Coins,
  Images,
  Layers,
  Plus,
  ScanFace,
  ScanSearch,
} from "lucide-react";
import { EditorialHero } from "@/components/editorial-hero";
import { ExampleSlider } from "@/components/example-slider";
import { occasions } from "@/lib/editorial";
import { plans } from "@/lib/platform/plans";
import { getCampaign } from "@/lib/platform/campaign";
import { campaigns } from "@/lib/campaigns";

import { publicMetadata } from "@/lib/seo/metadata";
import { Structured } from "@/components/seo/structured";

export const metadata = publicMetadata("/");
const tools = [
  {
    Icon: ScanFace,
    title: "Virtual fitting room",
    detail: "Preview a garment on your photo",
    href: "/virtual-try-on",
  },
  {
    Icon: ScanSearch,
    title: "Find it from a photo",
    detail: "Search clothing from a screenshot",
    href: "/find-clothes-from-picture",
  },
  {
    Icon: Layers,
    title: "Style within budget",
    detail: "Recreate the look for less",
    href: "/outfit-budget-calculator",
  },
];
const faqs = [
  [
    "How does a virtual try-on work?",
    "Upload a clear photo you have permission to use and choose one garment. The fitting room generates a visual simulation so you can explore the style. Check the retailer’s size chart for measurements.",
  ],
  [
    "Can I start with a screenshot?",
    "Yes. Open Discover, select image search, and upload your inspiration screenshot. You choose which image to send to the search provider.",
  ],
  [
    "Where do I buy the clothes?",
    "Open a merchant offer and complete your purchase with the retailer. The retailer confirms the final price, delivery, stock and returns policy.",
  ],
  [
    "What counts as a search credit?",
    "One external shopping request uses one search credit. A complete outfit can need several searches. The builder shows its expected usage before you run it.",
  ],
  [
    "Who can see my fitting-room photos?",
    "Your fitting-room uploads and results are private. You can explicitly share a selected result and revoke its share link later.",
  ],
];
export default async function Home() {
  const campaign = campaigns[await getCampaign()];
  const basic = plans.find((p) => p.id === "basic")!;
  return (
    <>
      <Structured path="/" />
      <div className="wrap">
        <EditorialHero campaign={campaign} />
        <nav className="tool-strip" aria-label="Ways to use WearIt">
          {tools.map(({ Icon, title, detail, href }) => (
            <Link href={href} key={href}>
              <span className="tool-icon">
                <Icon size={23} strokeWidth={1.5} />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
            </Link>
          ))}
        </nav>
        <section className="occasion-section">
          <div className="split-heading">
            <div>
              <p className="eyebrow">{campaign.collection}</p>
              <h2>
                The occasion <i>edit.</i>
              </h2>
            </div>
            <Link className="line-link" href="/occasions">
              Explore occasions
              <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="occasion-grid">
            {occasions.map((o) => (
              <Link href={"/" + o.slug} className="occasion-card" key={o.slug}>
                <div className="occasion-image">
                  <Image
                    fill
                    src={"/editorial/" + o.image + ".webp"}
                    sizes="(max-width: 650px) 46vw, 23vw"
                    alt={o.alt}
                  />
                </div>
                <h3>{o.name}</h3>
                <p>{o.detail}</p>
              </Link>
            ))}
          </div>
        </section>
        <section className="fitting-feature">
          <ExampleSlider />
          <div>
            <p className="eyebrow">Inside the fitting room</p>
            <h2>
              See the look
              <br />
              <i>on you.</i>
            </h2>
            <p>
              Start with your photo, choose a garment, then compare the two
              looks side by side. Drag the divider to explore this AI-generated
              example.
            </p>
            <Link href="/try-on" className="button">
              <Camera size={17} />
              Open the fitting room
            </Link>
            <small>
              A visual preview. Refer to the retailer for size and fit.
            </small>
          </div>
        </section>
        <section className="how-section">
          <p className="eyebrow">How it works</p>
          <h2>
            From a screenshot to <i>a shopping list.</i>
          </h2>
          <div className="how-grid">
            <article>
              <Images />
              <h3>Start with inspiration</h3>
              <p>
                Crop to the piece you love. A clear silhouette and visible
                texture help narrow the search.
              </p>
              <Link href="/discover?mode=image" className="line-link">
                Find clothes from a photo
              </Link>
            </article>
            <article>
              <Coins />
              <h3>Set a total budget</h3>
              <p>
                Give each piece a place in the outfit. Review real reported
                prices and swap individual items.
              </p>
              <Link href="/builder" className="line-link">
                Build a budget outfit
              </Link>
            </article>
            <article>
              <Layers />
              <h3>Compare your options</h3>
              <p>
                Look at merchant offers, shipping details and the time each
                price was checked before you buy.
              </p>
              <Link href="/clothing-price-comparison" className="line-link">
                Explore price comparison
              </Link>
            </article>
          </div>
        </section>
        <section className="membership-banner">
          <div>
            <p className="eyebrow">Membership</p>
            <h2>Your own fitting room.</h2>
            <p>
              Start with three free searches. Basic includes {basic.tryon}{" "}
              try-ons and {basic.search} searches per month.
            </p>
          </div>
          <Link className="button light-button" href="/pricing">
            Compare plans
          </Link>
        </section>
        <div className="membership-compare">
          <table>
            <caption>Compare the starting options</caption>
            <thead>
              <tr>
                <th scope="col">Included</th>
                {plans.slice(0, 3).map((p) => (
                  <th key={p.id} scope="col">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Price</th>
                {plans.slice(0, 3).map((p) => (
                  <td key={p.id}>
                    ${p.price}
                    {p.term === "month"
                      ? " / month"
                      : p.term === "one-time"
                        ? " once"
                        : ""}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Shopping searches</th>
                {plans.slice(0, 3).map((p) => (
                  <td key={p.id}>
                    {p.search}
                    {p.term === "month" ? " / month" : ""}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Virtual try-ons</th>
                {plans.slice(0, 3).map((p) => (
                  <td key={p.id}>
                    {p.tryon}
                    {p.term === "month" ? " / month" : ""}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <section className="faq-section">
          <div>
            <p className="eyebrow">WearIt guide</p>
            <h2>
              A few <i>answers.</i>
            </h2>
          </div>
          <div>
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={17} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="final-cta">
          <h2>
            What will you <i>wear?</i>
          </h2>
          <Link href="/try-on" className="button">
            Try Your First Outfit
          </Link>
        </section>
      </div>
    </>
  );
}
