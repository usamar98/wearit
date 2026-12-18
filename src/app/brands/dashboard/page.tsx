import { StudioPage, type StudioQuery } from "@/components/studio/StudioPage";

export const metadata = {
  title: "Fashion studio",
  robots: { index: false, follow: false },
};
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<StudioQuery>;
}) {
  return <StudioPage query={await searchParams} />;
}
