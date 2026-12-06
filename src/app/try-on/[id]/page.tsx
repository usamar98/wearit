import Result from "@/components/wardrobe/Result";
import "@/components/wardrobe/wardrobe.css";
export const metadata = {
  title: "Your fitting",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Result id={(await params).id} />;
}
