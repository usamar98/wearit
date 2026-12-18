import { StudioPage } from "@/components/studio/StudioPage";

const title = "AI Fashion Photography & Video Studio | WearBrief";
const description =
  "Turn a garment photo into on-model fashion photography and short videos. Choose a style, review your shots and animate your favorites in WearBrief.";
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
