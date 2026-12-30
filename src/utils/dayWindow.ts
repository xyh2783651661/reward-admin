/** 服务端自然日。已带时分秒的统计截点优先于整日末尾，避免跨时区重新计算。 */
export function dayWindow(query: Record<string, unknown>): string[] {
  const { startDate, endDate, through } = query;
  const valid = (d: unknown): d is string =>
    typeof d === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d;
  if (!valid(startDate) || !valid(endDate) || endDate < startDate) return [];
  const time =
    typeof through === "string" &&
    /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(through)
      ? through
      : "23:59:59";
  return [startDate + " 00:00:00", endDate + " " + time];
}
