import { LoginForm, PrivateMetadata } from "@/lib/platform/account-ui";
export const metadata = { ...PrivateMetadata, title: "Create an account" };
export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LoginForm signup query={await searchParams} />;
}
