import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PublicRadarSearch } from "@/components/brands/PublicRadarSearch";
import { PublicRadarNotebook } from "@/components/brands/PublicRadarNotebook";
import { BrandPageSchema } from "@/components/brands/BrandPageSchema";
import css from "@/components/brands/PublicRadar.module.css";
import { brandMetadata } from "@/lib/brands/marketing";
import { publicMarket } from "@/lib/brands/public-radar";
import { featuredPublicAds, searchPublicAdIndex } from "@/lib/brands/public-ad-index";

export const generateMetadata = () => brandMetadata("/adradar");

export default async function AdRadarPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const keyword = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const market = publicMarket(params.country);
  return (
    <div className={css.page}>
      <BrandPageSchema page="/adradar" />
      <section className={css.intro} aria-labelledby="adradar-title">
        <div>
          <h1 id="adradar-title">AdRadar</h1>
          <p>Find campaign images and videos by brand, product and market. Watch the ads here and keep the references you want to revisit.</p>
          <Link href="/brands/intelligence/ads" prefetch={false} className={css.textLink}>
            Open my research workspace <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <PublicRadarSearch key={JSON.stringify([keyword, market])}
          initialQuery={keyword} initialMarket={market} featured={featuredPublicAds()}
          initialResult={keyword ? { coverage: "archive", ads: searchPublicAdIndex(keyword, market), unavailableSources: [] } : undefined} />
      </section>
      <PublicRadarNotebook />
    </div>
  );
}
