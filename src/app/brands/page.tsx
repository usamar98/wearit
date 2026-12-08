import { BrandPageSchema } from "@/components/brands/BrandPageSchema";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { BusinessPricing } from "@/components/brands/BusinessPricing";
import { brandMetadata, brandResourcePages } from "@/lib/brands/marketing";
export const generateMetadata = () => brandMetadata("/brands");
const faqs = [
  [
    "How can a clothing brand use search demand to plan a campaign?",
    "Choose a product keyword, country and language in Fashion Demand Radar. A saved DataForSEO report shows the available estimated searches by month. Select a measured term, add a saved ad reference, and edit the campaign concept, planned assets and budget before approving production.",
  ],
  [
    "Can I use the same approved photo in different ads?",
    "Yes. Use an approved photo in an image ad, a carousel or a five-second product video. An on-model photo can also become a ten-second talking ad with your script. Review the results and download approved assets together from Campaign Builder.",
  ],
  [
    "Can I try the studio before opening a workspace?",
    "Yes. Open the sample campaign, choose a template, edit the copy and export an image or carousel. The interactive demo uses preloaded WearBrief imagery.",
  ],
  [
    "Where do the competitor advertisements come from?",
    "AdRadar uses ScrapeCreators to retrieve source records for supported Meta and TikTok searches when the integration is enabled. Source availability and geographic coverage vary. You can save a reference and turn its high-level direction into a brief for your own product.",
  ],
  [
    "Can I use my own logo, models and prices?",
    "Upload your logo and authorized model photos, or create and approve a reusable AI brand model. In Outfit photography you can style two to four of your products on one model. Save verified prices and offers in the product brief.",
  ],
  [
    "What is included in a campaign download?",
    "The campaign ZIP brings together approved photography and the approved ad designs, carousel cards and videos available for that campaign, with the brief and advertising copy. You can also download an individual image from the editor.",
  ],
  [
    "How do generation credits work?",
    "The studio shows a quote before each paid generation. Layout changes, draft saves and resizing existing images cost zero generation credits. Quotes and balance checks run again on the server before submission.",
  ],
];
export default function Brands() {
  return (
    <>
      <BrandPageSchema page="/brands" />
      <section className="brands-hero">
        <div className="brand-hero-text">
          <p className="brand-kicker">
            <span /> Fashion intelligence &amp; AI creative studio
          </p>
          <h1>
            Your product. Your brand. <em>An entire campaign.</em>
          </h1>
          <p>
            Plan your launch with search demand and real ad references. Turn one garment photo
            into on-model photography, editable ads, carousels and short video,
            then download the approved campaign in one ZIP.
          </p>
          <div className="brand-toolbar">
            <Link className="brand-primary" href="/brands/campaigns">
              Create Your First Campaign <ArrowUpRight size={17} />
            </Link>
            <Link className="brand-plain" href="/adradar">
              Explore Fashion Ads <ChevronRight size={16} />
            </Link>
          </div>
          <Link className="brand-demo-link" href="/brands/demo">
            Try the editor with a sample garment · No signup
          </Link>
        </div>
        <div className="brand-hero-art">
          <Image
            priority
            src="/editorial/winter-edit.webp"
            alt="Fashion editorial styled in layered winter clothing"
            fill
            sizes="(max-width: 760px) 100vw, 53vw"
          />
          <div className="brand-cover">
            <span>Studio Vale</span>
            <strong>
              The winter
              <br />
              <i>edition.</i>
            </strong>
            <small>Example campaign artwork</small>
          </div>
        </div>
      </section>
      <section className="brand-wrap brand-section">
        <div className="brand-section-head">
          <div>
            <p className="brand-kicker">The creative studio</p>
            <h2>See what you can make.</h2>
          </div>
          <Link className="brand-plain" href="/brands/demo">
            Open sample editor <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="brand-gallery">
          <figure>
            <Image
              src="/editorial/off-duty.webp"
              alt="Street-style editorial photograph used in the example campaign"
              sizes="(max-width:680px) 45vw, 30vw"
              width={640}
              height={800}
            />
            <figcaption>Original editorial photograph</figcaption>
          </figure>
          <figure>
            <div className="brand-sample">
              <Image
                src="/editorial/off-duty.webp"
                alt="The same editorial image cropped for a portrait advertisement"
                sizes="(max-width:680px) 45vw, 30vw"
                width={640}
                height={800}
              />
              <div>
                <small>Studio Vale</small>
                <strong>The off-duty edit</strong>
                <span>Explore the edit ↗</span>
              </div>
            </div>
            <figcaption>Finished static advertisement · demo</figcaption>
          </figure>
          <figure>
            <video
              controls
              muted
              playsInline
              preload="none"
              poster="/editorial/holiday-party.webp"
              src="/brands-examples/motion.webm"
              aria-label="Five-second motion layout demonstration"
            />
            <figcaption>
              Five-second motion layout · still-image demo
            </figcaption>
          </figure>
        </div>
      </section>
      <section className="brand-wrap brand-section">
        <div className="brand-showcase">
          <div>
            <p className="brand-kicker">Illustrative virtual fitting</p>
            <h2>Review the garment side by side.</h2>
            <p>
              Compare color, shape, fastenings and fabric before approving an
              image. This WearBrief styling illustration shows a white tee and a
              burgundy cardigan on the same figure.
            </p>
          </div>
          <figure>
            <Image
              src="/editorial/fitting-before.webp"
              alt="Illustrated model wearing a white T-shirt"
              width={360}
              height={480}
            />
            <figcaption>Before</figcaption>
          </figure>
          <figure>
            <Image
              src="/editorial/fitting-after.webp"
              alt="The same model styled in a buttoned burgundy cardigan"
              width={360}
              height={480}
            />
            <figcaption>After · AI styling illustration</figcaption>
          </figure>
        </div>
      </section>
      <section className="brand-process">
        <div className="brand-wrap brand-section">
          <p className="brand-kicker">From research to release</p>
          <h2>Build a campaign around your garment.</h2>
          <Link className="brand-plain" href="/brands/fashion-campaign-generator">
            How the Campaign Builder works <ArrowUpRight size={16} />
          </Link>
          <div className="brand-steps">
            {[
              [
                "Research the market",
                "Check how often shoppers search for a product in your market. Compare the same keyword across countries and save the observation that informs your campaign.",
                "intelligence/demand",
                "Open Demand Radar",
              ],
              [
                "Set the direction",
                "Combine the measured search and a saved AdRadar reference with your own product, audience and offer. Review the creative brief and estimated credits.",
                "campaigns/planner",
                "Open Campaign Planner",
              ],
              [
                "Approve and export",
                "Compare each shot with your garment. Reuse the approved photo in named ads, carousel slides and a video, then export the files and copy together.",
                "campaigns",
                "Open Campaign Builder",
              ],
            ].map(([t, d, p, action]) => (
              <article key={t}>
                <h3>{t}</h3>
                <p>{d}</p>
                <Link href={"/brands/" + p}>
                  {action} <ArrowUpRight size={15} />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="brand-wrap brand-section">
        <div className="brand-radar-peek">
          <div>
            <p className="brand-kicker">AdRadar workspace preview</p>
            <h2>Find an ad worth studying.</h2>
            <p>
              Search by garment, brand or category. Open a source record,
              compare creative choices and save a direction to your research
              board.
            </p>
          </div>
          <form action="/adradar">
            <label>
              Fashion ad search
              <input
                name="q"
                placeholder="Try a garment or brand name"
                maxLength={100}
              />
            </label>
            <button className="brand-primary">Explore the ad library</button>
            <small>View campaign images and videos in WearBrief.</small>
          </form>
        </div>
      </section>
      <section className="brand-wrap brand-section">
        <div className="brand-section-head">
          <div>
            <p className="brand-kicker">Business pricing</p>
            <h2>Choose your studio access.</h2>
          </div>
          <Link href="/brands/pricing">Pricing details</Link>
        </div>
        <Suspense fallback={<p>Loading current studio offers…</p>}>
          <BusinessPricing />
        </Suspense>
      </section>
      <section className="brand-wrap brand-section">
        <h2>Campaign guides and free tools.</h2>
        <div className="brand-links">
          {brandResourcePages.map((p) => (
            <Link href={p.path} key={p.path}>
              {p.title}
              <ChevronRight size={15} />
            </Link>
          ))}
        </div>
      </section>
      <section className="brand-wrap brand-section brand-faq">
        <h2>Questions from merchants.</h2>
        {faqs.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
    </>
  );
}
