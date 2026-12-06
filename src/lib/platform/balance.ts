type BalanceRow = {
  plan: string;
  search_quota: number;
  tryon_quota: number;
  used_search: number;
  used_tryon: number;
  entitled_ratio: number;
  expires_at: string | null;
};
export function summarizeBalances(rows: BalanceRow[]) {
  let recurringSearch = 0,
    recurringTryon = 0,
    purchasedSearch = 0,
    purchasedTryon = 0,
    freeSearch = 0;
  for (const row of rows) {
    if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) continue;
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
