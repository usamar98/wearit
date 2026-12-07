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
    <div className={styles.personal}>
      <Structured path="/personal" crumbs={[{ path: "/", label: "Home" }, { path: "/personal", label: title }]} />
      <div className={styles.personalInner}>
        <nav aria-label="Breadcrumb" className="seo-crumbs">
          <Link href="/">Home</Link> / <span aria-current="page">{title}</span>
        </nav>
        <EditorialHero campaign={campaign} looks={looks} heading="h1" />
        <PersonalTools />
        <UpcomingOccasions calendar={calendar} />
      </div>
    </div>
  );
}
