import { searchSite } from "@/lib/seo/environment";
import { brand } from "@/lib/site";
import { cardPath, catalogue, publicPages } from "@/lib/seo/registry";
export type Crumb = { path: string; label: string };
export function Structured({
  path,
  crumbs = [],
}: {
  path: string;
  crumbs?: Crumb[];
}) {
  const origin = searchSite.origin,
    page = publicPages.get(path);
  if (!origin || !page) return null;
  const publisher = {
    "@type": "Organization",
    "@id": origin + "/#organization",
    name: brand,
    url: origin + "/",
  };
  const website = {
    "@type": "WebSite",
    "@id": origin + "/#website",
    url: origin + "/",
    name: brand,
    alternateName: new URL(origin).hostname.replace(/^www\./, ""),
    publisher: { "@id": publisher["@id"] },
  };
  const url = origin + path;
  const webPageType = path === "/about" ? "AboutPage" : path === "/contact" ? "ContactPage" : "WebPage";
  const graph: Record<string, unknown>[] = [{
    "@type": webPageType,
    "@id": url + "#webpage",
    url,
    name: page.title,
    description: page.description,
    inLanguage: "en",
    isPartOf: { "@id": website["@id"] },
    publisher: { "@id": publisher["@id"] },
    ...(path === "/about" ? { about: { "@id": publisher["@id"] } } : {}),
    ...(path === "/" || path === "/personal" ? { mainEntity: { "@id": url + "#app" } } : {}),
  }];
  if (path === "/" || path === "/about") graph.push(publisher, website);
  if (path === "/" || path === "/personal")
    graph.push({
      "@type": "WebApplication",
      "@id": url + "#app",
      name: path === "/" ? brand : `Personal ${brand}`,
      applicationCategory: path === "/" ? ["BusinessApplication", "LifestyleApplication"] : "LifestyleApplication",
      operatingSystem: "Web browser",
      url: origin + path,
      description: page.description,
      publisher: { "@id": publisher["@id"] },
      isPartOf: { "@id": website["@id"] },
    });
  if (crumbs.length > 1)
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.label,
        item: origin + c.path,
      })),
    });
  if (page.kind === "article" && path.startsWith("/guides/"))
    graph.push({
      "@type": "Article",
      headline: catalogue.get(path)?.h1 ?? page.title,
      description: page.description,
      mainEntityOfPage: origin + path,
      dateModified: page.updated + "T00:00:00Z",
      author: publisher,
      publisher,
      image: [origin + cardPath(path, "social")],
    });
  return graph.length ? (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": graph,
        }).replace(/</g, "\\u003c"),
      }}
    />
  ) : null;
}
