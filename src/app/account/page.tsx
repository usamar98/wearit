import Link from "next/link";
import {
  AccountShell,
  AccountNav,
  PrivateMetadata,
  SetupNote,
  pageUser,
} from "@/lib/platform/account-ui";
import { isAdmin, userDb } from "@/lib/platform/server";
export const metadata = { ...PrivateMetadata, title: "Your account" };
export const dynamic = "force-dynamic";
export default async function Account() {
  const user = await pageUser("/account");
  if (!user)
    return (
      <AccountShell label="Your WearBrief account" title="Your profile">
        <SetupNote />
        <Link className="button secondary" href="/discover">
          Explore Discover
        </Link>
      </AccountShell>
    );
  const { data } = await (await userDb())
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .single();
  return (
    <AccountShell
      label="Your WearBrief account"
      title={data?.display_name || "Your profile"}
    >
      <AccountNav />
      {isAdmin(user) && <Link className="button secondary" href="/admin">Open administration</Link>}
      <section className="member-panel">
        <h2>Personal details</h2>
        <p>{user.email}</p>
        <Link href="/account/settings" className="button secondary">
          Edit profile
        </Link>
      </section>
      <section className="member-panel">
        <h2>Your wardrobe</h2>
        <p>Revisit pieces and fitting-room previews you have collected.</p>
        <Link href="/saved" className="button secondary">
          Open saved looks
        </Link>
      </section>
      <form action="/auth/logout" method="post">
        <button className="button secondary">Sign out</button>
      </form>
    </AccountShell>
  );
}
