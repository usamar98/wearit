import Builder from "@/components/shopping/builder";
export const metadata = {
  title: "Complete My Look · Outfit builder",
  description:
    "Pin garments from your closet, shop the missing pieces within your budget and save the complete outfit.",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { q, budget, pin, pins, collection } = await searchParams;
  const amount = Number(budget);
  const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
  const selected = [pin, pins]
    .flat()
    .flatMap((value) => value?.split(",") || [])
    .filter((id) => uuid.test(id))
    .slice(0, 12)
    .join(",");
  const from =
    typeof collection === "string" && uuid.test(collection) ? collection : "";
  return (
    <Builder
      key={[q, budget, selected, from].join("|")}
      initialPins={selected}
      collection={from}
      initialDescription={typeof q === "string" ? q.slice(0, 450) : undefined}
      initialBudget={
        typeof budget === "string" &&
        budget.trim() &&
        Number.isFinite(amount) &&
        amount >= 0 &&
        amount <= 100000
          ? String(amount)
          : "150"
      }
    />
  );
}
