import { AccountNav, AccountShell, PrivateMetadata, SetupNote, pageUser } from "@/lib/platform/account-ui";
import { userDb } from "@/lib/platform/server";

export const metadata = { ...PrivateMetadata, title: "Your account" };
export const dynamic = "force-dynamic";

export default async function Account() {
  const user = await pageUser("/account");
  if (!user) return <AccountShell label="WearBrief" title="Your account"><SetupNote /></AccountShell>;

  const db = await userDb();
  const { data: profile } = await db.from("profiles").select("display_name").eq("user_id", user.id).maybeSingle();
  return (
    <AccountShell label="WearBrief" title="Your account">
      <AccountNav />
      <section className="member-panel">
        <h2>Profile</h2>
        {profile?.display_name && <p>{profile.display_name}</p>}
        <p>{user.email}</p>
      </section>
      <form action="/auth/logout" method="post">
        <button className="button secondary">Sign out</button>
      </form>
    </AccountShell>
  );
}
