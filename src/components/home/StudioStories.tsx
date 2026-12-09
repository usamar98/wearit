import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import styles from "./studio-stories.module.css";

const comparisons = [
  {
    id: "knitwear",
    label: "Knitwear",
    before: "/studio-scroll/knit-flat.webp",
    beforeAlt: "A striped knit sweater laid flat",
    beforeLabel: "Product flat lay",
    after: "/studio-scroll/knit-studio.webp",
    afterAlt:
      "A model wearing the same striped knit sweater",
    afterLabel: "On-model photograph",
    note: "A striped knit from flat lay to on-model photograph.",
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

export default function StudioStories() {
  return (
    <section
      id="transformations"
      tabIndex={-1}
      className={`${styles.stories} ${styles.transformations}`}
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
          <Link href="/brands/dashboard?new=1" prefetch={false} className={styles.storyLink}>
            Create campaign <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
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
