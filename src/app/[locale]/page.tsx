import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/locales";
import { StudioPage } from "@/components/studio/StudioPage";
export { generateMetadata } from "../page";

export default async function LocalizedHome({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <StudioPage query={{}} />;
}
