import FittingComparison from "@/components/wardrobe/FittingComparison";
import "@/components/wardrobe/wardrobe.css";
export const metadata = {
  title: "Compare fittings",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ left?: string; right?: string; offer?: string }>;
}) {
  const { left, right, offer } = await searchParams;
  return (
    <FittingComparison
      key={[left, right, offer].join("/")}
      left={left}
      right={right}
      offer={offer}
    />
  );
}
