import { BrandPageSchema } from "@/components/brands/BrandPageSchema";
import Link from "next/link";
import DemoEditor from "@/components/brands/DemoEditor";
import { brandMetadata } from "@/lib/brands/marketing";
export const generateMetadata = () => brandMetadata("/brands/demo");
export default async function Demo({
  searchParams,
}: {
  searchParams: Promise<{ example?: string | string[] }>;
}) {
  const requested = (await searchParams).example;
  const example =
    requested === "winter" || requested === "evening" ? requested : "street";
  return (
    <div className="brand-wrap brand-section">
      <BrandPageSchema page="/brands/demo" />
      <Link href="/brands">WearBrief for Brands</Link>
      <header className="brand-intro">
        <p className="brand-kicker">Interactive demonstration</p>
        <h1>The sample campaign studio.</h1>
        <p>
          Explore an example collection from the fictional Studio Vale. Change
          the headline, try a template or build a carousel. Approve your design
          to download it. This demo uses WearBrief editorial images and runs in
          your browser.
        </p>
      </header>
      <DemoEditor key={example} example={example} />
    </div>
  );
}
