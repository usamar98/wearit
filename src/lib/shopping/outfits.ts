import { cost, type Offer, type Plan } from "./types";

export type Board = { name: string; items: Offer[]; total: number };
export function hasRetailerLink(p: Offer) {
  return !!p.url && !/(^|\.)google\.[a-z.]+$/.test(new URL(p.url).hostname);
}
function deliveryFit(offer: Offer, eventDate: string) {
  if (!eventDate || !offer.delivery) return 0;
  const date = offer.delivery.match(/\b(\d{4}-\d\d-\d\d)\b/);
  if (date) return date[1] <= eventDate ? 1 : -1;
  const monthDate = offer.delivery.match(
    /\b(?:by|arrives)\s+(?:[A-Z][a-z]{2},?\s+)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})\b/i,
  );
  if (!monthDate) return 0;
  const months = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];
  const md =
    String(months.indexOf(monthDate[1].toLowerCase()) + 1).padStart(2, "0") +
    "-" +
    monthDate[2].padStart(2, "0");
  const checked = offer.checkedAt.slice(0, 10);
  const year = Number(checked.slice(0, 4)) + (md < checked.slice(5) ? 1 : 0);
  return year + "-" + md <= eventDate ? 1 : -1;
}
export function candidates(
  plan: Plan,
  groups: Offer[][],
  currency: string,
  budget: number,
  eventDate = "",
) {
  return plan.pieces.map((piece, i) => {
    const terms = piece.query
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 2);
    return (groups[i] ?? [])
      .filter(
        (p) =>
          hasRetailerLink(p) &&
          p.currency === currency &&
          cost(p) !== null &&
          cost(p)! <= budget &&
          (piece.category === "unknown" || p.category === piece.category) &&
          deliveryFit(p, eventDate) >= 0,
      )
      .map((p, rank) => ({
        p,
        score:
          terms.filter((t) => p.title.toLowerCase().includes(t)).length * 3 +
          deliveryFit(p, eventDate) * 8 +
          (p.rating ?? 0) / 5 +
          1 / (rank + 1),
      }))
      .sort((a, b) => b.score - a.score || cost(a.p)! - cost(b.p)!);
  });
}
export function outfitBoards(
  plan: Plan,
  groups: Offer[][],
  currency: string,
  budget: number,
  eventDate = "",
): Board[] {
  if (
    !Number.isSafeInteger(budget) ||
    budget <= 0 ||
    !plan.pieces.length ||
    plan.pieces.length > 4
  )
    return [];
  const all = candidates(plan, groups, currency, budget, eventDate);
  // Keep the cheapest and highest-scoring options in each bounded combination search.
  const pools = all.map((items) => [
    ...new Map(
      [
        ...items.slice(0, 10),
        ...[...items].sort((a, b) => cost(a.p)! - cost(b.p)!).slice(0, 5),
      ].map((v) => [v.p.url, v]),
    ).values(),
  ]);
  type Choice = { items: Offer[]; total: number; score: number };
  const winners: (Choice | undefined)[] = [];
  const chosen: Offer[] = [];
  function visit(index: number, total: number, score: number) {
    if (index === pools.length) {
      const metrics = [-total, score - total / budget, total];
      for (let k = 0; k < 3; k++)
        if (!winners[k] || metrics[k] > winners[k]!.score)
          winners[k] = { items: [...chosen], total, score: metrics[k] };
      return;
    }
    for (const { p, score: rank } of pools[index]) {
      const next = total + cost(p)!;
      if (next > budget || chosen.some((item) => item.url === p.url)) continue;
      chosen.push(p);
      visit(index + 1, next, score + rank);
      chosen.pop();
    }
  }
  visit(0, 0, 0);
  const seen = new Set<string>();
  return winners.flatMap((board, i) => {
    if (!board) return [];
    const signature = board.items.map((p) => p.url).join("|");
    if (seen.has(signature)) return [];
    seen.add(signature);
    return [
      {
        items: board.items,
        total: board.total,
        name: ["Budget", "Best value", "Premium within budget"][i],
      },
    ];
  });
}
