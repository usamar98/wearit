import Builder from "@/components/shopping/builder";
export const metadata = {
  title: "Find an outfit within your budget",
  description:
    "Turn outfit inspiration into a shopping list with alternatives priced within your budget.",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; budget?: string | string[] }>;
}) {
  const { q, budget } = await searchParams;
  const amount = Number(budget);
  return (
    <Builder
      key={[q, budget].join("|")}
      initialDescription={typeof q === "string" ? q.slice(0, 450) : undefined}
      initialBudget={
        Number.isFinite(amount) && amount >= 1 && amount <= 100000
          ? String(amount)
          : "150"
      }
    />
  );
}
