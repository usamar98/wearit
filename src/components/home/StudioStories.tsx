import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import styles from "./studio-stories.module.css";

const comparisons = [
  {
    id: "knitwear",
    label: "Knitwear",
    before: "/editorial/fitting-before.webp",
    beforeAlt: "Front view of a woman in a white T-shirt and jeans",
    beforeLabel: "Reference portrait",
    after: "/editorial/fitting-after.webp",
    afterAlt:
      "The same woman in the same pose wearing a buttoned burgundy cardigan",
    afterLabel: "Illustrative fitting",
    note: "A knitwear styling study on the same model.",
  },
  {
    id: "outerwear",
    label: "Outerwear",
    before: "/editorial/winter-edit.webp",
    beforeAlt: "Street-style photograph of a woman wearing a camel overcoat",
    beforeLabel: "Editorial photograph",
    after: "/home-studio/winter-campaign.webp",
    afterAlt:
      "The camel coat photograph in a finished Winter Edition sample advertisement",
    afterLabel: "Exported campaign",
    note: "A street-style photograph becomes a branded winter campaign.",
  },
  {
    id: "eveningwear",
    label: "Eveningwear",
    before: "/editorial/holiday-party.webp",
    beforeAlt: "A burgundy velvet dress photographed in warm evening light",
    beforeLabel: "Editorial photograph",
    after: "/home-studio/evening-campaign.webp",
    afterAlt:
      "The velvet dress in the finished Evening Edit sample advertisement",
    afterLabel: "Exported campaign",
    note: "The original dress photograph, reframed in an evening campaign.",
  },
];

const workflow = [
  ["Research", "Save an ad reference and start a brief."],
  ["Upload", "Add a photograph of your garment."],
  ["Generate", "Choose a style and review the quoted credits."],
  ["Customize", "Set the crop, headline and brand details."],
  ["Export", "Approve and download your finished artwork."],
];

const audiences = [
  [
    "Clothing boutiques",
    "Introduce the next delivery.",
    "/brands/industries/clothing-boutiques",
  ],
  [
    "Independent labels",
    "Build the story of a collection.",
    "/brands/fashion-campaign-generator",
  ],
  [
    "Shopify sellers",
    "Plan imagery for each colorway.",
    "/brands/shopify-fashion-photography",
  ],
  [
    "Manufacturers",
    "Prepare sample imagery for buyers.",
    "/brands/industries/clothing-manufacturers",
  ],
];

const samples = [
  {
    example: "winter",
    title: "The winter edition",
    image: "/editorial/winter-edit.webp",
    alt: "A woman in a camel wool coat on a stone-lined city street",
    format: "Outerwear",
  },
  {
    example: "street",
    title: "The off-duty edit",
    image: "/editorial/off-duty.webp",
    alt: "A man in a dark jacket and sand-colored trousers outside a townhouse",
    format: "Menswear",
  },
  {
    example: "evening",
    title: "The evening edit",
    image: "/editorial/holiday-party.webp",
    alt: "A woman in a velvet evening dress in a candlelit room",
    format: "Eveningwear",
  },
];

function StoryLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} prefetch={false} className={styles.storyLink}>
      {children}
      <ArrowUpRight size={16} aria-hidden="true" />
    </Link>
  );
}

function Transformations() {
  return (
    <section
      id="transformations"
      className={styles.transformations}
      aria-labelledby="home-transform-title"
    >
      <div className={`${styles.wrap} ${styles.transformLayout}`}>
        <div className={styles.copy}>
          <p className={styles.label}>Product transformations</p>
          <h2 id="home-transform-title" className={styles.title}>
            Before <i>&amp;</i> after.
          </h2>
          <p className={styles.description}>
            Compare the original photograph with a styled look or a finished ad.
            Choose a garment to see both frames.
          </p>
          <StoryLink href="/brands/demo">Try the sample editor</StoryLink>
        </div>
        <fieldset className={styles.comparison}>
          <legend className={styles.visuallyHidden}>
            Choose a garment comparison
          </legend>
          {comparisons.map((item, index) => (
            <Fragment key={item.id}>
              <input
                type="radio"
                name="home-comparison"
                id={`home-comparison-${item.id}`}
                className={styles.choice}
                defaultChecked={index === 0}
                aria-controls={`home-pair-${item.id}`}
              />
              <label
                htmlFor={`home-comparison-${item.id}`}
                className={styles.choiceLabel}
              >
                {item.label}
              </label>
              <div
                id={`home-pair-${item.id}`}
                className={styles.comparePanel}
                role="group"
                aria-label={item.note}
              >
                {[
                  [item.before, item.beforeAlt, item.beforeLabel],
                  [item.after, item.afterAlt, item.afterLabel],
                ].map(([src, alt, caption]) => (
                  <figure key={src}>
                    <div className={styles.compareFrame}>
                      <Image
                        src={src}
                        alt={alt}
                        fill
                        sizes="(max-width: 760px) 46vw, (max-width: 1150px) 31vw, 360px"
                      />
                    </div>
                    <figcaption>{caption}</figcaption>
                  </figure>
                ))}
              </div>
            </Fragment>
          ))}
        </fieldset>
      </div>
    </section>
  );
}

export default function StudioStories() {
  return (
    <div className={styles.stories}>
      <Transformations />
      <section
        id="adradar"
        className={styles.radar}
        aria-labelledby="home-radar-title"
      >
        <div className={`${styles.wrap} ${styles.radarLayout}`}>
          <figure className={styles.radarFigure}>
            <div className={styles.radarImage}>
              <Image
                src="/home-studio/adradar-preview.webp"
                alt="WearIt AdRadar’s fashion ad library with a velvet dress search in the United Kingdom"
                width={1360}
                height={812}
                sizes="(max-width: 760px) 86vw, 54vw"
              />
            </div>
            <figcaption>
              <span>AdRadar workspace · example UK search</span>
              <a href="/home-studio/adradar-preview.webp">
                View full size <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </figcaption>
          </figure>
          <div className={styles.copy}>
            <p className={styles.label}>AdRadar</p>
            <h2 id="home-radar-title" className={styles.title}>
              Read the ads behind the <i>campaign.</i>
            </h2>
            <p className={styles.description}>
              Search by garment or advertiser. Study the hook, format and offer,
              then turn a saved reference into a brief for your own collection.
            </p>
            <StoryLink href="/brands/intelligence/ads">
              Explore fashion ad research
            </StoryLink>
          </div>
        </div>
      </section>

      <section
        id="studio"
        className={styles.studios}
        aria-labelledby="home-studio-title"
      >
        <div className={styles.wrap}>
          <div className={styles.sectionIntro}>
            <p className={styles.label}>The creative studios</p>
            <h2 id="home-studio-title" className={styles.title}>
              Direct the shoot. <i>Design the ad.</i>
            </h2>
          </div>
          <div className={styles.studioGrid}>
            <article className={styles.study}>
              <figure>
                <div className={styles.fashionFrame}>
                  <Image
                    src="/editorial/after-dark.webp"
                    alt="Fashion study of a silver sequin dress and its draped neckline in evening light"
                    fill
                    sizes="(max-width: 680px) 92vw, 49vw"
                  />
                </div>
                <figcaption>Eveningwear · editorial lighting study</figcaption>
              </figure>
              <h3>AI Fashion Studio</h3>
              <p>
                Direct an on-model portrait, a clean catalog frame or a
                lifestyle scene. Compare the result with your garment before
                approving it.
              </p>
              <StoryLink href="/brands/studio/photography">
                Open Fashion Studio
              </StoryLink>
            </article>
            <article className={styles.study}>
              <figure>
                <div className={styles.proofSheet}>
                  <Image
                    src="/home-studio/evening-campaign.webp"
                    alt="The Evening Edit, a static dress advertisement exported from WearIt"
                    width={864}
                    height={1080}
                    sizes="(max-width: 680px) 45vw, 23vw"
                  />
                  <video
                    controls
                    playsInline
                    muted
                    preload="none"
                    poster="/home-studio/motion-poster.webp"
                    className={styles.film}
                    aria-label="Five-second fashion motion layout sample, without sound"
                  >
                    <source
                      src="/brands-examples/motion.webm"
                      type="video/webm"
                    />
                    <a href="/brands-examples/motion.webm">
                      Download the motion sample
                    </a>
                  </video>
                </div>
                <figcaption>
                  Exported image ad and five-second motion layout · studio
                  samples
                </figcaption>
              </figure>
              <h3>AI Ad Studio</h3>
              <p>
                Set the headline, crop and colors on a static ad or carousel.
                For a motion campaign, start with an approved still.
              </p>
              <StoryLink href="/brands/studio/image-ads">
                Open Ad Studio
              </StoryLink>
            </article>
          </div>
        </div>
      </section>

      <section
        className={styles.workflow}
        aria-labelledby="home-workflow-title"
      >
        <div className={styles.wrap}>
          <h2 id="home-workflow-title" className={styles.workflowTitle}>
            Your campaign workflow
          </h2>
          <ol className={styles.steps}>
            {workflow.map(([step, explanation], index) => (
              <li key={step}>
                <div>
                  <h3>{step}</h3>
                  {index < workflow.length - 1 && (
                    <ArrowRight size={17} aria-hidden="true" />
                  )}
                </div>
                <p>{explanation}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        className={styles.audiences}
        aria-labelledby="home-audience-title"
      >
        <div className={`${styles.wrap} ${styles.audienceLayout}`}>
          <div className={styles.copy}>
            <p className={styles.label}>Industry guides</p>
            <h2 id="home-audience-title" className={styles.title}>
              Find your <i>brief.</i>
            </h2>
          </div>
          <ul className={styles.audienceList}>
            {audiences.map(([title, description, url]) => (
              <li key={url}>
                <Link href={url} prefetch={false}>
                  <span>{title}</span>
                  <small>{description}</small>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="showcase"
        className={styles.showcase}
        aria-labelledby="home-showcase-title"
      >
        <div className={styles.wrap}>
          <div className={styles.showcaseHeader}>
            <div>
              <p className={styles.label}>Creative showcase</p>
              <h2 id="home-showcase-title" className={styles.title}>
                The campaign <i>edits.</i>
              </h2>
            </div>
            <p className={styles.description}>
              Open a sample campaign and make the artwork your own in the
              editor.
            </p>
          </div>
          <div className={styles.edits}>
            {samples.map((sample) => (
              <Link
                href={`/brands/demo?example=${sample.example}`}
                key={sample.example}
                prefetch={false}
                className={styles.edit}
              >
                <div className={styles.editImage}>
                  <Image
                    src={sample.image}
                    alt={sample.alt}
                    fill
                    sizes={
                      sample.example === "winter"
                        ? "(max-width: 520px) 92vw, 36vw"
                        : "(max-width: 520px) 43vw, 30vw"
                    }
                  />
                </div>
                <p>{sample.format}</p>
                <div>
                  <h3>{sample.title}</h3>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
