import { StudioPage, type StudioQuery } from "@/components/studio/StudioPage";

import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getLocale();
  return {
    title: t("Fashion studio"),
    robots: { index: false, follow: false },
  };
}
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<StudioQuery>;
}) {
  return <StudioPage query={await searchParams} />;
}
