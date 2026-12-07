import { searchSite } from "@/lib/seo/environment";
export function BrandPageSchema({
  page,
}: {
  page: "/brands" | "/brands/demo" | "/brands/pricing";
}) {
  const name =
    page === "/brands"
      ? "WearIt for Brands"
      : page.endsWith("demo")
        ? "WearIt sample campaign editor"
        : "WearIt business packages";
  const origin = searchSite.origin;
  const data: Record<string, unknown>[] = [
    {
      "@type": page.endsWith("pricing") ? "WebPage" : "WebApplication",
      name,
      ...(origin ? { url: origin + page } : {}),
      ...(!page.endsWith("pricing")
        ? {
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web browser",
          }
        : {}),
      ...(page.endsWith("demo") ? { isAccessibleForFree: true } : {}),
    },
  ];
  if (origin && page !== "/brands")
    data.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "WearIt for Brands",
          item: origin + "/brands",
        },
        { "@type": "ListItem", position: 2, name, item: origin + page },
      ],
    });
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": data,
        }).replaceAll("<", "\\u003c"),
      }}
    />
  );
}
