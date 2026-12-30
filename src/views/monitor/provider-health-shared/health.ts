type Row = { enabled: boolean; status: string };
export function healthState(row: Row) {
  if (!row.enabled) return "DISABLED";
  return ["UP", "DOWN", "WARN", "SUSPENDED"].includes(row.status)
    ? row.status
    : "UNKNOWN";
}
export function healthMatches(row: Row, filter: string) {
  const state = healthState(row);
  return (
    filter === "all" ||
    filter === state ||
    (filter === "abnormal" && ["WARN", "DOWN", "UNKNOWN"].includes(state))
  );
}
export function healthCounts(rows: Row[]) {
  const counts: Record<string, number> = {
    UP: 0,
    WARN: 0,
    DOWN: 0,
    SUSPENDED: 0,
    DISABLED: 0,
    UNKNOWN: 0
  };
  rows.forEach(row => counts[healthState(row)]++);
  const enabled = rows.length - counts.DISABLED;
  return {
    counts,
    enabled,
    availability: enabled ? Math.round((counts.UP * 1000) / enabled) / 10 : null
  };
}
