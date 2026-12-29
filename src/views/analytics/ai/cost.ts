import type { ModelCostStats } from "@/api/analytics";

export function filterCosts(
  rows: ModelCostStats[],
  keyword: string,
  mode: string,
  currency: string
) {
  const text = keyword.trim().toLowerCase();
  return rows.filter(
    r =>
      (!text ||
        [r.provider, r.model].some(name =>
          name?.toLowerCase().includes(text)
        )) &&
      (!currency || r.currency === currency) &&
      (mode !== "failed" || (r.failedCalls ?? 0) > 0) &&
      (mode !== "unpriced" || !r.priced)
  );
}
export function modelQuery(
  row: ModelCostStats,
  failures = false
): Record<string, string> {
  const q: Record<string, string> = { billingModel: row.model };
  if (row.provider) q.model = row.provider;
  if (failures) q.status = "FAIL";
  return q;
}
export function currencyPrefix(unit = "CNY") {
  return unit === "CNY" ? "¥" : unit === "USD" ? "$" : unit + " ";
}
