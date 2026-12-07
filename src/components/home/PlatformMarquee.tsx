import styles from "./platform-marquee.module.css";

const platforms = [
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["tiktok", "TikTok"],
  ["youtube", "YouTube"],
  ["pinterest", "Pinterest"],
  ["google", "Google Search"],
  ["amazon", "Amazon"],
  ["snapchat", "Snapchat"],
  ["reddit", "Reddit"],
  ["linkedin", "LinkedIn"],
  ["microsoftbing", "Microsoft Bing"],
] as const;

export default function PlatformMarquee() {
  return (
    <section className={styles.strip} aria-label="Advertising platforms">
      <div className={styles.viewport}>
        {[false, true].map((duplicate) => (
          <ul
            key={duplicate ? "repeat" : "original"}
            className={styles.group}
            role="list"
            aria-hidden={duplicate || undefined}
          >
            {platforms.map(([icon, name]) => (
              <li key={icon} className={styles.platform}>
                <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <use href={`/platforms.svg#${icon}`} />
                </svg>
                {name}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
