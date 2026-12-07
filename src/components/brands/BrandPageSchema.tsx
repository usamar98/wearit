import { searchSite } from "@/lib/seo/environment";
import { brand, businessBrand } from "@/lib/site";
import { brandPublicPages } from "@/lib/brands/marketing";
const names = {
  "/adradar": "AdRadar",
  "/brands": businessBrand,
  "/brands/demo": `${brand} sample campaign editor`,
  "/brands/pricing": `${brand} business pricing`,
} as const;

export function BrandPageSchema({
  page,
}: {
  page: keyof typeof names;
}) {
  const name = names[page];
  const origin = searchSite.origin;
  const details = brandPublicPages.find((item) => item.path === page);
  const data: Record<string, unknown>[] = [
    {
      "@type": page.endsWith("pricing") ? "WebPage" : "WebApplication",
      name,
      description: details?.description,
      inLanguage: "en",
      ...(origin ? {
        "@id": origin + page + (page.endsWith("pricing") ? "#webpage" : "#app"),
        url: origin + page,
        isPartOf: { "@id": origin + "/#website" },
        publisher: { "@id": origin + "/#organization" },
        ...(details ? { image: origin + details.image } : {}),
      } : {}),
      ...(!page.endsWith("pricing")
        ? {
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web browser",
          }
        : {}),
      ...(page === "/brands/demo" || page === "/adradar" ? { isAccessibleForFree: true } : {}),
    },
  ];
  if (origin && page.startsWith("/brands/"))
    data.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: businessBrand,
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
