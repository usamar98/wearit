import { PolicyPage, policyMetadata } from "@/components/policy-page";
export function generateMetadata() {
  return policyMetadata("terms");
}
export default function Page() {
  return <PolicyPage name="terms" />;
}
