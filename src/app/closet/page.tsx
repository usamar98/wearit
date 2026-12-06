import PersonalCloset from "@/components/closet/PersonalCloset";
import "@/components/wardrobe/wardrobe.css";
import "@/components/closet/closet.css";

export const metadata = {
  title: "My closet",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PersonalCloset />;
}
