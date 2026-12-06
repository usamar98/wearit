import Builder from "@/components/shopping/builder";
export const metadata = {
  title: "AI occasion stylist",
  description: "Plan a shoppable look for your next occasion.",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ occasion?: string | string[] }>;
}) {
  const { occasion } = await searchParams;
  const event = typeof occasion === "string" ? occasion : undefined;
  return <Builder key={event} stylist initialOccasion={event} />;
}
