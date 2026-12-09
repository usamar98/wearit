import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import styles from "./campaign-workflow.module.css";

const steps = [
  {
    label: "Add product",
    artwork: false,
    photo: "/home-studio/ivory-blazer-upload.webp",
    alt: "Ivory linen blazer with a matching belt on a wooden hanger",
  },
  {
    label: "Approve look",
    artwork: false,
    photo: "/home-studio/ivory-blazer-model.webp",
    alt: "Studio model wearing the same ivory blazer and matching trousers",
  },
  {
    label: "Download ads",
    artwork: true,
    photo: "/home-studio/ivory-blazer-model.webp",
    alt: "The approved model portrait in a sample Studio Vale campaign layout",
  },
] as const;

export default function CampaignWorkflow() {
  return (
    <section id="campaign-builder" className={styles.workflow} aria-labelledby="campaign-builder-heading">
      <div className={styles.inner}>
        <header className={styles.intro}>
          <p className={styles.kicker}>How it works</p>
          <h2 id="campaign-builder-heading">One blazer. <em>An entire campaign.</em></h2>
          <p className={styles.description}>
            Paste your product link or upload a garment photo. Check the fit, color and details
            on the model before creating your ads.
          </p>
        </header>
        <ol className={styles.steps} role="list">
          {steps.map(({ label, photo, alt, artwork }) => (
            <li key={label}>
              <figure>
                <div className={artwork ? styles.artwork : styles.frame}>
                  {artwork && <span className={styles.imprint}>Studio Vale</span>}
                  <Image
                    src={photo}
                    alt={alt}
                    width={768}
                    height={1024}
                    sizes="(max-width: 720px) 31vw, (max-width: 1200px) 30vw, 352px"
                    className={styles.photo}
                  />
                  {artwork && <span className={styles.adHeadline}>The<br /><i>Linen Edit</i></span>}
                </div>
                <figcaption className={styles.caption}>
                  {label}
                  {!artwork && <ArrowRight size={16} aria-hidden="true" />}
                </figcaption>
              </figure>
            </li>
          ))}
        </ol>
        <div className={styles.handoff}>
          <div>
            <h3>Download the campaign</h3>
            <p>One ZIP brings together an image ad, carousel slides and a short video featuring the same approved look.</p>
          </div>
          <div className={styles.workflowLinks}>
            <Link href="/brands/dashboard?new=1" prefetch={false} className={styles.action}>Create campaign <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
