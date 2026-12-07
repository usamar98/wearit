import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Plus,
  Camera,
  Coins,
  Images,
  Layers,
  ScanFace,
  ScanSearch,
} from "lucide-react";
import StudioStories from "@/components/home/StudioStories";
import CampaignReel from "@/components/home/CampaignReel";
import styles from "@/components/home/studio-home.module.css";
import { EditorialHero } from "@/components/editorial-hero";
import { ExampleSlider } from "@/components/example-slider";
import { UpcomingOccasions } from "@/components/home/UpcomingOccasions";
import { OutfitQuestions } from "@/components/home/OutfitQuestions";
import { plans } from "@/lib/platform/plans";
import { getCampaign } from "@/lib/platform/campaign";
import { campaigns } from "@/lib/campaigns";
import { homepageOccasions } from "@/lib/upcoming-occasions";

import { publicMetadata } from "@/lib/seo/metadata";
import { Structured } from "@/components/seo/structured";

export const metadata = publicMetadata("/");
export const revalidate = 60;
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
export default async function Home() {
  const campaign = campaigns[await getCampaign()];
  const { calendar, looks } = homepageOccasions();
  const basic = plans.find((p) => p.id === "basic")!;
  return (
    <div className={styles.home}>
      <Structured path="/" />
      <section className={styles.hero} aria-labelledby="studio-home-title">
        <div className={styles.heroCopy}>
          <p className={styles.heroLabel}>
            Fashion intelligence &amp; creative studio
          </p>
          <h1 id="studio-home-title">
            One product photo. <em>An entire campaign.</em>
          </h1>
          <p className={styles.heroDeck}>
            Research fashion ads, create AI product photography and turn your
            collection into an original campaign.
          </p>
          <div className={styles.heroActions}>
            <Link
              className={styles.primary}
              href="/brands/campaigns"
              prefetch={false}
            >
              Create Your Campaign <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              className={styles.secondary}
              href="/brands/intelligence/ads"
              prefetch={false}
            >
              Explore AdRadar <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <CampaignReel />
      </section>
      <StudioStories />
      <section
        id="personal"
        className={styles.personal}
        aria-label="Personal WearIt"
      >
        <div className={styles.personalInner}>
          <EditorialHero campaign={campaign} looks={looks} />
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
          <nav
            className={styles.personalTools}
            aria-label="Personal wardrobe and account"
          >
            <Link href="/discover" prefetch={false}>
              Discover looks
            </Link>
            <Link href="/closet" prefetch={false}>
              My closet
            </Link>
            <Link href="/stylist" prefetch={false}>
              AI stylist
            </Link>
            <Link href="/saved" prefetch={false}>
              Saved looks
            </Link>
            <Link href="/account" prefetch={false}>
              My account
            </Link>
          </nav>
          <details className={styles.resources}>
            <summary>
              Occasion calendar &amp; invitation outfits{" "}
              <Plus size={18} aria-hidden="true" />
            </summary>
            <UpcomingOccasions calendar={calendar} />
          </details>
          <details className={styles.resources}>
            <summary>
              Fitting room, shopping guides &amp; personal plans{" "}
              <Plus size={18} aria-hidden="true" />
            </summary>
            <div className={styles.resourcesContent}>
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
                    Wondering how a different cut would look? Drag the divider
                    to compare this portrait with its AI-generated fitting, then
                    explore the virtual try-on tool.
                  </p>
                  <Link href="/virtual-try-on" className="button">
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
                    <Link
                      href="/find-clothes-from-picture"
                      className="line-link"
                    >
                      Find clothes from a photo
                    </Link>
                  </article>
                  <article>
                    <Coins />
                    <h3>Set a total budget</h3>
                    <p>
                      Pin the pieces you own and set a spending limit for the
                      rest. Keep room for delivery when comparing retailer
                      offers.
                    </p>
                    <Link href="/builder" className="line-link">
                      Build a budget outfit
                    </Link>
                  </article>
                  <article>
                    <Layers />
                    <h3>Compare your options</h3>
                    <p>
                      Look at merchant offers, shipping details and the time
                      each price was checked before you buy.
                    </p>
                    <Link
                      href="/clothing-price-comparison"
                      className="line-link"
                    >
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
            </div>
          </details>
          <details className={styles.resources}>
            <summary>
              Outfit planning FAQs <Plus size={18} aria-hidden="true" />
            </summary>
            <div className={styles.resourcesContent}>
              <OutfitQuestions />
            </div>
          </details>
        </div>
      </section>
      <section className={styles.closing} aria-labelledby="closing-title">
        <div className={styles.closingInner}>
          <div>
            <p className={styles.label}>WearIt for Brands</p>
            <h2 id="closing-title">
              Start with <em>your garment.</em>
            </h2>
          </div>
          <div>
            <Link
              className={styles.primary}
              href="/brands/campaigns"
              prefetch={false}
            >
              Create Your Campaign <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              className={styles.secondary}
              href="/brands/demo"
              prefetch={false}
            >
              Try the sample editor{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
