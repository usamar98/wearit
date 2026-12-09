import { LoginForm } from "@/lib/platform/account-ui";

export const dynamic = "force-dynamic";

export default function Home() {
  return <LoginForm signup={false} query={{ next: "/account" }} />;
}
