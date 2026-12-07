import FittingRoom from "@/components/wardrobe/FittingRoom";
import "@/components/wardrobe/wardrobe.css";
export const metadata = {
  title: "Virtual Fitting Room",
  description:
    "Try a garment on your own photograph with WearBrief’s private virtual fitting room.",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ offer?: string }>;
}) {
  return <FittingRoom offer={(await searchParams).offer} />;
}
