import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import styles from "./campaign-workflow.module.css";

const steps = [
  {
    label: "Upload",
    photo: "/home-studio/ivory-blazer-upload.webp",
    alt: "Ivory linen blazer with a matching belt on a wooden hanger",
  },
  {
    label: "Create",
    photo: "/home-studio/ivory-blazer-model.webp",
    alt: "Studio model wearing the same ivory blazer and matching trousers",
  },
  {
    label: "Campaign",
    photo: "/home-studio/ivory-blazer-model.webp",
    alt: "The approved model portrait in a sample Studio Vale campaign layout",
  },
] as const;

export default function CampaignWorkflow() {
  return (
    <section id="campaign-builder" className={styles.workflow} aria-labelledby="campaign-builder-heading">
      <div className={styles.inner}>
        <header className={styles.intro}>
          <p className={styles.kicker}>Campaign Builder</p>
          <h2 id="campaign-builder-heading">One blazer. <em>An entire campaign.</em></h2>
          <p className={styles.description}>
            Start with a product photo. Approve the on-model shot, then use it for image ads,
            carousels and short videos you can download together.
          </p>
        </header>
        <ol className={styles.steps} role="list">
          {steps.map(({ label, photo, alt }) => (
            <li key={label}>
              <figure>
                <div className={label === "Campaign" ? styles.artwork : styles.frame}>
                  {label === "Campaign" && <span className={styles.imprint}>Studio Vale</span>}
                  <Image
                    src={photo}
                    alt={alt}
                    width={768}
                    height={1024}
                    sizes="(max-width: 720px) 31vw, (max-width: 1200px) 30vw, 352px"
                    className={styles.photo}
                  />
                  {label === "Campaign" && <span className={styles.adHeadline}>The<br /><i>Linen Edit</i></span>}
                </div>
                <figcaption className={styles.caption}>
                  {label}
                  {label !== "Campaign" && <ArrowRight size={16} aria-hidden="true" />}
                </figcaption>
              </figure>
            </li>
          ))}
        </ol>
        <div className={styles.handoff}>
          <div>
            <h3>Plan the linen edit for your market</h3>
            <p>Look up “linen blazer” in <Link href="/brands/intelligence/demand" prefetch={false}>Fashion Demand Radar</Link>.
              Save an ad reference in <Link href="/brands/intelligence/ads" prefetch={false}>AdRadar</Link> and build a brief for your own blazer.
              Your approved shot can anchor the carousel cover, a fit-detail ad and a short film in one campaign download.</p>
          </div>
          <div className={styles.workflowLinks}>
            <Link href="/brands/campaigns/planner" prefetch={false} className={styles.action}>Plan a campaign <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link href="/brands/campaigns" prefetch={false}>Open Campaign Builder</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
