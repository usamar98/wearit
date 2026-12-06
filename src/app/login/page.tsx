import { LoginForm, PrivateMetadata } from "@/lib/platform/account-ui";
export const metadata = { ...PrivateMetadata, title: "Sign in" };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LoginForm signup={false} query={await searchParams} />;
}
