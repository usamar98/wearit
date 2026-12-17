import { Saved } from "@/components/outfits/Saved";
export const metadata = {
  title: "Saved looks",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Saved />;
}
