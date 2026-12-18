import { getLocale } from "@/lib/i18n/server";
import {
  AccountNav,
  AccountShell,
  PrivateMetadata,
  SetupNote,
  pageUser,
} from "@/lib/platform/account-ui";
import { userDb } from "@/lib/platform/server";
import { AdminTesting } from "@/components/outfits/AdminTesting";
import {
  activeTester,
  isTester,
  readTesting,
  testSummary,
  photoRate,
  shopRate,
} from "@/lib/outfits/testing";
import { settings } from "@/lib/outfits/server";
import { virtualFittingCostUsd } from "@/lib/wardrobe/fal";

export const metadata = { ...PrivateMetadata, title: "Your account" };
export const dynamic = "force-dynamic";

export default async function Account() {
  const { t } = await getLocale();
  const user = await pageUser("/account");
  if (!user)
    return (
      <AccountShell label="WearBrief" title={t("Your account")}>
        <SetupNote />
      </AccountShell>
    );

  const db = await userDb();
  const { data: profile } = await db
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .maybeSingle();
  const allowed = isTester(user);
  const summary = allowed
    ? await readTesting(user)
        .then(testSummary)
        .catch(() => null)
    : null;
  return (
    <AccountShell label="WearBrief" title={t("Your account")}>
      <AccountNav />
      {allowed && (
        <AdminTesting
          enabled={!!(await activeTester(user))}
          summary={summary}
          config={settings(true)}
          fitting={!!process.env.FAL_KEY}
          shopping={
            process.env.SHOPPING_PROVIDER === "serpapi"
              ? "SerpApi"
              : "DataForSEO"
          }
          rates={{
            photo: photoRate(),
            shop: shopRate(),
            fitting: virtualFittingCostUsd,
          }}
        />
      )}
      <section className="member-panel">
        <h2>{t("Profile")}</h2>
        {profile?.display_name && <p>{profile.display_name}</p>}
        <p>{user.email}</p>
      </section>
      <form action="/auth/logout" method="post">
        <button className="button secondary">{t("Sign out")}</button>
      </form>
    </AccountShell>
  );
}
