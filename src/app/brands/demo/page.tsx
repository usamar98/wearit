import { permanentRedirect } from "next/navigation";

export default function RetiredCampaignDemo() {
  permanentRedirect("/brands/dashboard?new=1");
}
