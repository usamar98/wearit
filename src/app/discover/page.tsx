import Discover from "@/components/shopping/discover";
export const metadata = {
  title: "Discover clothing",
  description:
    "Find clothing with text or a screenshot and compare reported prices across supported online stores.",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; mode?: string | string[] }>;
}) {
  const { q, mode } = await searchParams;
  return (
    <Discover
      key={[q, mode].join("|")}
      initial={typeof q === "string" ? q.slice(0, 300) : undefined}
      initialMode={typeof mode === "string" ? mode : undefined}
      exactEnabled={process.env.SHOPPING_PROVIDER === "serpapi"}
    />
  );
}
