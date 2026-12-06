import SavedLooks from "@/components/wardrobe/SavedLooks";
import "@/components/wardrobe/wardrobe.css";
export const metadata = {
  title: "Saved Looks",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ collection?: string }>;
}) {
  return <SavedLooks initial={(await searchParams).collection} />;
}
