import { searchSite } from "@/lib/seo/environment";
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
    name: "WearIt",
    url: origin + "/about",
  };
  const website = {
    "@type": "WebSite",
    "@id": origin + "/#website",
    url: origin + "/",
    name: "WearIt",
    publisher: { "@id": publisher["@id"] },
  };
  const graph: Record<string, unknown>[] = [];
  if (path === "/" || path === "/about") graph.push(publisher, website);
  if (path === "/")
    graph.push({
      "@type": "WebApplication",
      name: "WearIt",
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Web browser",
      url: origin + "/",
      description: page.description,
      publisher: { "@id": publisher["@id"] },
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
