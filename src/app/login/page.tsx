import { LoginForm, PrivateMetadata } from "@/lib/platform/account-ui";
import { getLocale } from "@/lib/i18n/server";
export async function generateMetadata() {
  const { t } = await getLocale();
  return { ...PrivateMetadata, title: t("Sign in") };
}
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LoginForm signup={false} query={await searchParams} />;
}
