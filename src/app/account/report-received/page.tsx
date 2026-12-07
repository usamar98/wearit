import Link from "next/link";
import { AccountShell, PrivateMetadata } from "@/lib/platform/account-ui";
export const metadata = { ...PrivateMetadata, title: "Report received" };
export default function ReportReceived() {
  return (
    <AccountShell label="Community" title="Report received">
      <p>Reported shared looks are queued for review.</p>
      <Link href="/" className="button secondary">
        Return to WearBrief
      </Link>
    </AccountShell>
  );
}
