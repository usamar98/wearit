import { StudioPage } from "@/components/studio/StudioPage";

import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { locale, t } = await getLocale();
  const title = t("AI Fashion Photography, Video & UGC Ads | WearBrief");
  const description = t(
    "Create on-model fashion photos, product videos and UGC ads from one garment photo. Add a spoken introduction and editable subtitles in WearBrief.",
  );
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: locale === "en" ? "/" : "/" + locale,
      languages: {
        en: "/",
        de: "/de",
        fr: "/fr",
        es: "/es",
        it: "/it",
        "x-default": "/",
      },
    },
    openGraph: {
      title,
      description,
      images: ["/home-studio/ivory-blazer-model.webp"],
    },
  };
}

export default function Home() {
  return <StudioPage query={{}} />;
}
