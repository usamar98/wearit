import { StudioPage } from "@/components/studio/StudioPage";

const title = "AI Fashion Photography, Video & UGC Ads | WearBrief";
const description =
  "Create on-model fashion photos, product videos and UGC ads from one garment photo. Add a spoken introduction and editable subtitles in WearBrief.";
export const metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    title,
    description,
    images: ["/home-studio/ivory-blazer-model.webp"],
  },
};

export default function Home() {
  return <StudioPage query={{}} />;
}
