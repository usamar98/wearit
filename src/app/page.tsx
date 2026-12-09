import Link from "next/link";
import { ArrowRight } from "lucide-react";
import StudioStories from "@/components/home/StudioStories";
import CampaignHero from "@/components/home/CampaignHero";
import PlatformMarquee from "@/components/home/PlatformMarquee";
import CampaignWorkflow from "@/components/home/CampaignWorkflow";
import StudioSequence from "@/components/home/StudioSequence";
import styles from "@/components/home/studio-home.module.css";
import { Structured } from "@/components/seo/structured";
import { publicMetadata } from "@/lib/seo/metadata";
import { brand } from "@/lib/site";

export const metadata = publicMetadata("/");
export default function Home() {
  return (
    <div className={styles.home}>
      <Structured path="/" />
      <CampaignHero />
      <PlatformMarquee />
      <CampaignWorkflow />
      <StudioSequence />
      <StudioStories />
      <section className={styles.closing} aria-labelledby="closing-title">
        <div className={styles.closingInner}>
          <div>
            <p className={styles.label}>{brand} for Brands</p>
            <h2 id="closing-title">
              Start with <em>your garment.</em>
            </h2>
          </div>
          <div>
            <Link
              className={styles.primary}
              href="/brands/dashboard?new=1"
              prefetch={false}
            >
              Create campaign <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
