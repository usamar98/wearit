import { PolicyPage } from "@/components/policy-page";
import { policies } from "@/lib/policies";
export const metadata = {
  title: policies.privacy.title,
  robots: { index: false, follow: false },
};
export default function Page() {
  return <PolicyPage name="privacy" />;
}
