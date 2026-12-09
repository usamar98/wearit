import { Camera, Coins, Images, Layers, Plus } from "lucide-react";
import { ExampleSlider } from "@/components/example-slider";
import { OutfitQuestions } from "@/components/home/OutfitQuestions";
import Link from "next/link";
import { EditorialHero } from "@/components/editorial-hero";
import { PersonalTools } from "@/components/home/PersonalTools";
import { UpcomingOccasions } from "@/components/home/UpcomingOccasions";
import styles from "@/components/home/studio-home.module.css";
import { Structured } from "@/components/seo/structured";
import { campaigns } from "@/lib/campaigns";
import { getCampaign } from "@/lib/platform/campaign";
import { publicMetadata } from "@/lib/seo/metadata";
import { brand } from "@/lib/site";
import { homepageOccasions } from "@/lib/upcoming-occasions";

export const metadata = publicMetadata("/personal");
export const revalidate = 60;

export default async function Personal() {
  const title = `Personal ${brand}`;
  const campaign = campaigns[await getCampaign()];
  const { looks, calendar } = homepageOccasions();
  return (
    <section className={styles.personal} aria-label={title}>
      <Structured path="/personal" crumbs={[{ path: "/", label: "Home" }, { path: "/personal", label: title }]} />
      <div className={styles.personalInner}>
        <nav aria-label="Breadcrumb" className="seo-crumbs">
          <Link href="/">Home</Link> / <span aria-current="page">{title}</span>
        </nav>
        <EditorialHero campaign={campaign} looks={looks} heading="h1" />
        <PersonalTools />
        <UpcomingOccasions calendar={calendar} />
        <details className={styles.resources}>
          <summary>
            Fitting room &amp; shopping guides{" "}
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
                <h2>Your fitting credits.</h2>
                <p>
                  Each virtual try-on uses one fitting credit. Your account
                  shows your balance and recent activity.
                </p>
              </div>
              <Link className="button light-button" href="/usage">
                View my credits
              </Link>
            </section>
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
  );
}
