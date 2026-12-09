import Link from "next/link";

export const metadata = { title: "Contact support" };

export default function Contact() {
  const email = process.env.WEARIT_SUPPORT_EMAIL?.trim();
  return (
    <section className="page-shell">
      <h1>Account support</h1>
      <p>Manage your <Link href="/account/settings">account settings</Link> or open <Link href="/billing">billing</Link> to review your membership.</p>
      {email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && <p>For help, email <a href={"mailto:" + email}>{email}</a>.</p>}
    </section>
  );
}
