import SharedPage from "@/components/wardrobe/SharedPage";
import { shareMetadata } from "@/lib/wardrobe/shares";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return shareMetadata((await params).token, "poll");
}
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <SharedPage kind="poll" token={(await params).token} />;
}
