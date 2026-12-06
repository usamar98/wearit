import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { invitationLooks, upcomingOccasions } from "@/lib/upcoming-occasions";
import { imageDescriptions } from "@/lib/seo/editorial/types";
import styles from "./upcoming-occasions.module.css";

const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function UpcomingOccasions() {
  return (
    <>
      <section
        id="upcoming-occasions"
        className={styles.section}
        aria-labelledby="occasion-calendar-heading"
      >
        <div className={styles.header}>
          <h2 id="occasion-calendar-heading">
            Upcoming <i>occasions.</i>
          </h2>
          <Link className="line-link" href="/occasions">
            All occasion outfit ideas{" "}
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <div className={styles.cards}>
          {upcomingOccasions().map((occasion) => (
            <article key={occasion.date} className={styles.card}>
              <div className={styles.photo}>
                <Image
                  src={"/editorial/" + occasion.image + ".webp"}
                  alt={imageDescriptions[occasion.image]}
                  fill
                  sizes="(max-width: 390px) 90px, (max-width: 720px) 28vw, 30vw"
                />
              </div>
              <div className={styles.copy}>
                <time dateTime={occasion.date}>
                  {dateLabel.format(new Date(occasion.date))}
                </time>
                <h3>{occasion.title}</h3>
                <p>{occasion.idea}</p>
                <Link href={occasion.href} className={styles.action}>
                  {occasion.action} <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section
        aria-labelledby="invitation-heading"
        className={`${styles.section} ${styles.invitations}`}
      >
        <div className={styles.header}>
          <h2 id="invitation-heading">For your next <i>invitation.</i></h2>
        </div>
        <div className={styles.looks}>
          {invitationLooks.map((look) => (
            <article className={styles.look} key={look.title}>
              <div className={styles.portrait}>
                <Image
                  src={look.photo.src}
                  alt={look.photo.alt}
                  fill
                  sizes="(max-width: 720px) 92vw, (min-width: 1700px) 490px, 30vw"
                />
              </div>
              <div className={styles.copy}>
                <h3>{look.title}</h3>
                <p>{look.idea}</p>
                <Link
                  href={{ pathname: "/builder", query: { q: look.brief } }}
                  className={styles.action}
                >
                  {look.action} <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
