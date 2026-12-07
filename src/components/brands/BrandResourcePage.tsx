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

export function BrandResourcePage({
  resource: r,
}: {
  resource: BrandResource;
}) {
  const related = brandResource(r.related),
    origin = searchSite.origin;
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
          {r.path === "/brands/fashion-campaign-generator" && (
            <Link className="brand-primary" href="/brands/campaigns" prefetch={false}>
              Open Campaign Builder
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
          <Link href="/brands/demo">View the campaign demo →</Link>
        </aside>
      </div>
      <nav className={styles.related} aria-label="Related brand resources">
        <h2>Continue planning</h2>
        {related && <Link href={related.path}>{related.title} →</Link>}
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
