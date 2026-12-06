import { PolicyPage } from "@/components/policy-page";
import { policies } from "@/lib/policies";
export const metadata = {
  title: policies.terms.title,
  robots: { index: false, follow: false },
};
export default function Page() {
  return <PolicyPage name="terms" />;
}
