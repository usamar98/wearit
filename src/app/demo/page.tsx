import { notFound } from "next/navigation";
import Link from "next/link";
import { ExampleSlider } from "@/components/example-slider";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Illustrative fitting demo",
  robots: { index: false, follow: false },
};
export default function Demo() {
  if (process.env.DEMO_MODE !== "true") notFound();
  return (
    <div className="page-shell">
      <p className="eyebrow">Interactive demo · sample images</p>
      <h1>Explore a fitting.</h1>
      <p className="mb-6">
        Move the divider to compare two editorial samples. This walkthrough uses
        no uploads, provider requests or credits.
      </p>
      <section className="fitting-feature">
        <ExampleSlider />
        <div>
          <h2>The burgundy cardigan</h2>
          <p>
            A burgundy knit changes the neckline, sleeve length and color
            palette of the outfit. In your own fitting, start with a clear
            portrait and an image of one garment.
          </p>
          <Link href="/try-on" className="button">
            Open my fitting room
          </Link>
        </div>
      </section>
    </div>
  );
}
