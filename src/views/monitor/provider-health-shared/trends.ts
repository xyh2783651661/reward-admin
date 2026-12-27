export type Board = "geo" | "ai" | "image";
export type TrendSource = {
  provider: string;
  poolName?: string;
  successCounts: number[];
  failCounts: number[];
  noResultCounts: number[];
  costCounts: number[];
  costTotalsMs: number[];
};
export type Trend = { dates: string[]; items: TrendSource[] };
export type RecordFilter = {
  provider: string;
  poolName?: string;
  status: "" | "FAIL" | "NO_RESULT";
  createdTime: string[];
};

export function poolLabel(pool?: string) {
  switch (pool) {
    case "ip-location-pool":
      return "IP 归属地";
    case "reverse-geocode-pool":
      return "逆地理编码";
    case "place-search-pool":
      return "POI 搜索";
    default:
      return pool || "-";
  }
}
export function sourceId(item: { provider: string; poolName?: string }) {
  return JSON.stringify([item.poolName ?? "", item.provider]);
}
export function asTrend(data: Trend, days: number) {
  if (
    !Array.isArray(data?.dates) ||
    data.dates.length !== days ||
    !Array.isArray(data.items) ||
    data.dates.some(d => !/^\d{4}-\d{2}-\d{2}$/.test(d)) ||
    data.items.some(
      i =>
        !i?.provider ||
        [
          i.successCounts,
          i.failCounts,
          i.noResultCounts,
          i.costCounts,
          i.costTotalsMs
        ].some(
          a =>
            !Array.isArray(a) ||
            a.length !== days ||
            a.some(n => !Number.isSafeInteger(n) || n < 0)
        )
    )
  )
    throw new Error("趋势数据不完整，请稍后重试");
  return data;
}

function stats(rows: TrendSource[], indexes: number[]) {
  let success = 0,
    failed = 0,
    empty = 0,
    samples = 0,
    cost = 0;
  for (const row of rows)
    for (const i of indexes) {
      success += row.successCounts[i];
      failed += row.failCounts[i];
      empty += row.noResultCounts[i];
      cost += row.costTotalsMs[i];
      samples += row.costCounts[i];
    }
  const total = success + failed + empty;
  return {
    total,
    success,
    failed,
    empty,
    average: samples ? Math.round(cost / samples) : null,
    rate:
      success + failed
        ? Number(((100 * failed) / (success + failed)).toFixed(2))
        : null
  };
}
export function summarize(data: Trend, source: string, date: string) {
  const items = data.items.filter(i => !source || sourceId(i) === source);
  const indexes = data.dates
    .map((_, i) => i)
    .filter(i => !date || data.dates[i] === date);
  const daily = data.dates.map((date, i) => ({ date, ...stats(items, [i]) }));
  const rows = items
    .map(item => ({
      provider: item.provider,
      poolName: item.poolName,
      key: sourceId(item),
      ...stats([item], indexes)
    }))
    .filter(x => x.total > 0)
    .sort(
      (a, b) =>
        b.failed - a.failed ||
        b.empty - a.empty ||
        b.total - a.total ||
        a.key.localeCompare(b.key)
    );
  const dates = indexes.map(i => data.dates[i]);
  return {
    rows,
    daily,
    summary: stats(items, indexes),
    peak: Math.max(1, ...daily.map(d => d.total)),
    range: dates.length
      ? [dates[0] + " 00:00:00", dates[dates.length - 1] + " 23:59:59"]
      : []
  };
}
