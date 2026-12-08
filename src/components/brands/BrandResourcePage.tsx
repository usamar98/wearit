import Link from "next/link";
import Image from "next/image";
import {
  brandResource,
  brandResourcePages,
  type BrandResource,
} from "@/lib/brands/marketing";
import { searchSite } from "@/lib/seo/environment";
import { businessBrand } from "@/lib/site";
import { BrandResourceTool } from "./BrandResourceTool";
import styles from "./BrandResources.module.css";

const studioLinks: Record<string, [string, string]> = {
  "/brands/ai-fashion-photography": ["/brands/studio/photography", "Photograph your product"],
  "/brands/ai-clothing-models": ["/brands/studio/brand-models", "Create a reusable brand model"],
  "/brands/shopify-fashion-photography": ["/brands/studio/photography", "Create product photography"],
  "/brands/fashion-ad-generator": ["/brands/studio/image-ads", "Design a fashion ad"],
  "/brands/instagram-ad-generator": ["/brands/studio/carousel-ads", "Build an Instagram carousel"],
  "/brands/fashion-video-generator": ["/brands/studio/video-ads", "Animate an approved photo"],
  "/brands/tiktok-ad-generator": ["/brands/studio/talking-ads", "Create a talking ad"],
  "/brands/competitor-ad-research": ["/brands/intelligence/ads", "Research an ad"],
  "/brands/fashion-campaign-generator": ["/brands/campaigns", "Open Campaign Builder"],
};

type SamplePair = { before: string; after: string; from: string; to: string; video?: string };
const blazerSample: SamplePair = {
  before: "/home-studio/ivory-blazer-upload.webp", after: "/home-studio/ivory-blazer-model.webp",
  from: "Source · belted ivory blazer", to: "On-model studio portrait",
};
const adSample: SamplePair = {
  before: "/editorial/winter-edit.webp", after: "/home-studio/winter-campaign.webp",
  from: "Source · camel coat portrait", to: "Finished ad · The winter edition",
};
const motionSample: SamplePair = {
  before: "/editorial/holiday-party.webp", after: "/home-studio/motion-poster.webp",
  from: "Source · velvet evening dress", to: "Five-second vertical motion layout", video: "/brands-examples/motion.webm",
};
const samples: Record<string, SamplePair> = {
  "/brands/ai-fashion-photography": blazerSample, "/brands/shopify-fashion-photography": blazerSample,
  "/brands/fashion-ad-generator": adSample, "/brands/instagram-ad-generator": adSample,
  "/brands/fashion-campaign-generator": adSample, "/brands/fashion-video-generator": motionSample,
  "/brands/tiktok-ad-generator": motionSample,
};

export function BrandResourcePage({
  resource: r,
}: {
  resource: BrandResource;
}) {
  const related = brandResource(r.related),
    origin = searchSite.origin;
  const action = studioLinks[r.path];
  const sample = samples[r.path];
  const other = brandResourcePages.filter(
    (p) =>
      p.category === r.category && p.path !== r.path && p.path !== r.related,
  );
  const crumbs = [
    { name: businessBrand, path: "/brands" },
    { name: r.title, path: r.path },
  ];
  const data = origin
    ? {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            itemListElement: crumbs.map((c, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: c.name,
              item: origin + c.path,
            })),
          },
          {
            "@type": "WebPage",
            "@id": origin + r.path + "#webpage",
            url: origin + r.path,
            isPartOf: { "@id": origin + "/#website" },
            publisher: { "@id": origin + "/#organization" },
            about: { "@id": origin + "/brands#app" },
            name: r.title,
            description: r.description,
            primaryImageOfPage: { "@type": "ImageObject", url: origin + r.image },
            inLanguage: "en",
          },
        ],
      }
    : null;
  return (
    <article className={styles.wrap}>
      {data && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(data).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <nav aria-label="Breadcrumb" className={styles.crumb}>
        <Link href="/brands">{businessBrand}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{r.title}</span>
      </nav>
      <header className={styles.hero}>
        <div>
          <h1>{r.title}</h1>
          <p>{r.description}</p>
          {action && (
            <Link className="brand-primary" href={action[0]} prefetch={false}>
              {action[1]}
            </Link>
          )}
        </div>
        <Image
          src={r.image}
          alt=""
          width={600}
          height={390}
          sizes="(max-width: 700px) 100vw, 40vw"
          className={styles.image}
        />
      </header>
      {r.tool && <BrandResourceTool tool={r.tool} />}
      {sample && <section className={styles.sample} aria-label="Product photo transformation">
        <h2>From source to campaign</h2>
        <div>
          <figure><Image src={sample.before} alt={sample.from} width={500} height={610} sizes="(max-width: 700px) 45vw, 350px" /><figcaption>{sample.from}</figcaption></figure>
          <figure>{sample.video
            ? <video controls playsInline preload="none" poster={sample.after} aria-label={sample.to} src={sample.video} />
            : <Image src={sample.after} alt={sample.to} width={500} height={610} sizes="(max-width: 700px) 45vw, 350px" />}
            <figcaption>{sample.to}</figcaption></figure>
        </div>
      </section>}
      <div className={styles.columns}>
        <section>
          <h2>{r.task}</h2>
          <ol>
            {r.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
        <aside>
          <h2>Working example</h2>
          <p>{r.example}</p>
          <Link href="/brands/dashboard?new=1">Create campaign →</Link>
        </aside>
      </div>
      <nav className={styles.related} aria-label="Related brand resources">
        <h2>Continue planning</h2>
        {related && <Link href={related.path}>{related.title} →</Link>}
        {(r.tool === "aspect" || r.path === "/brands/ai-fashion-photography") &&
          <Link href="/brands/tools/product-photo-cleanup">Clean up a product background before resizing →</Link>}
        {action && <Link href="/brands/campaigns/planner" prefetch={false}>Plan the audience, assets and budget →</Link>}
        <Link href="/brands/pricing">Compare business plans →</Link>
        <details>
          <summary>
            More{" "}
            {r.category === "Workflow"
              ? "campaign workflows"
              : r.category === "Free tool"
                ? "free tools"
                : "industry guides"}
          </summary>
          {other.map((p) => (
            <Link key={p.path} href={p.path}>
              {p.title}
            </Link>
          ))}
        </details>
      </nav>
    </article>
  );
}
