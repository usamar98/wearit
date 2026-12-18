import { LoginForm, PrivateMetadata } from "@/lib/platform/account-ui";
import { getLocale } from "@/lib/i18n/server";
export async function generateMetadata() {
  const { t } = await getLocale();
  return { ...PrivateMetadata, title: t("Create an account") };
}
export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LoginForm signup query={await searchParams} />;
}
