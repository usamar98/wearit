type BalanceRow = {
  source_key?: string;
  plan: string;
  search_quota: number;
  tryon_quota: number;
  used_search: number;
  used_tryon: number;
  entitled_ratio: number;
  expires_at: string | null;
};
export function summarizeBalances(rows: BalanceRow[]) {
  const now = Date.now();
  const testAllowance = rows.find(row =>
    row.source_key?.startsWith("staff-test:") && row.entitled_ratio > 0 &&
    row.expires_at && Date.parse(row.expires_at) > now
  );
  let recurringSearch = 0,
    recurringTryon = 0,
    purchasedSearch = 0,
    purchasedTryon = 0,
    freeSearch = 0;
  for (const row of testAllowance ? [testAllowance] : rows) {
    if (row.expires_at && Date.parse(row.expires_at) <= now) continue;
    const search = Math.max(
      0,
      Math.floor(row.search_quota * row.entitled_ratio) - row.used_search,
    );
    const tryon = Math.max(
      0,
      Math.floor(row.tryon_quota * row.entitled_ratio) - row.used_tryon,
    );
    if (row.plan === "free") freeSearch += search;
    else if (row.expires_at) {
      recurringSearch += search;
      recurringTryon += tryon;
    } else if (row.plan !== "promotion") {
      purchasedSearch += search;
      purchasedTryon += tryon;
    }
  }
  return {
    recurringSearch,
    recurringTryon,
    purchasedSearch,
    purchasedTryon,
    freeSearch,
    search: freeSearch + recurringSearch + purchasedSearch,
    tryon: recurringTryon + purchasedTryon,
  };
}
