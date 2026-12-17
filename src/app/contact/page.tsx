import Link from "next/link";
import { supportEmail } from "@/lib/policies";

export const metadata = { title: "Contact support" };

export default function Contact() {
  const email = supportEmail;
  return (
    <section className="page-shell">
      <h1>WearBrief support</h1>
      <p>For an undelivered Look Pass, include your receipt reference and the date of payment. Please leave out card numbers and personal photos.</p>
      <p>Manage your <Link href="/account/settings">account settings</Link> or open <Link href="/billing">billing</Link> to review your membership.</p>
      {email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && <p>For help, email <a href={"mailto:" + email}>{email}</a>.</p>}
    </section>
  );
}
