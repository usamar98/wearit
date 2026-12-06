import { markets, type Market } from "@/lib/shopping/types";

export type BudgetPiece = { name: string; weight: number };
export type Allocation = { name: string; cents: number };

export function centsFromInput(input: string): number | null {
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const value =
    Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  return value <= 10_000_000 ? value : null;
}

// Largest-remainder rounding keeps the displayed category caps equal to the available amount.
export function allocateBudget(
  total: number,
  reserve: number,
  pieces: readonly BudgetPiece[],
): Allocation[] {
  if (
    !Number.isSafeInteger(total) ||
    !Number.isSafeInteger(reserve) ||
    total <= 0 ||
    total > 10_000_000 ||
    reserve < 0 ||
    reserve >= total ||
    !pieces.length ||
    pieces.some(
      (p) => !Number.isInteger(p.weight) || p.weight <= 0 || p.weight > 100,
    )
  )
    return [];
  const available = total - reserve;
  const weight = pieces.reduce((sum, p) => sum + p.weight, 0);
  const rows = pieces.map((p, index) => {
    const amount = available * p.weight;
    return {
      name: p.name,
      index,
      cents: Math.floor(amount / weight),
      remainder: amount % weight,
    };
  });
  const pennies = available - rows.reduce((sum, p) => sum + p.cents, 0);
  const order = [...rows].sort(
    (a, b) => b.remainder - a.remainder || a.index - b.index,
  );
  for (let i = 0; i < pennies; i++) order[i].cents++;
  return rows.map(({ name, cents }) => ({ name, cents }));
}

export function pieceQuery(piece: Allocation, market: Market) {
  return (
    piece.name +
    " up to " +
    markets[market].currency +
    " " +
    (piece.cents / 100).toFixed(2)
  );
}

export function deliveredPrice(price: string, shipping: string): number | null {
  const item = centsFromInput(price),
    delivery = centsFromInput(shipping);
  return item === null || delivery === null ? null : item + delivery;
}
