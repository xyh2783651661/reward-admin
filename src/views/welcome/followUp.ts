export function elapsed(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(Number(seconds)) || seconds < 0)
    return "—";
  if (seconds < 60) return "不足 1 分钟";
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours < 1) return minutes + " 分钟";
  if (hours < 24)
    return hours + " 小时" + (minutes % 60 ? " " + (minutes % 60) + " 分" : "");
  return (
    Math.floor(hours / 24) +
    " 天" +
    (hours % 24 ? " " + (hours % 24) + " 小时" : "")
  );
}

export function queueFilter(alertState = "OPEN") {
  return {
    alertState,
    source: "",
    alertLevel: "",
    alertDays: null as number | null,
    keyword: ""
  };
}
export function queueQuery(
  filter: ReturnType<typeof queueFilter>,
  current: number
) {
  return {
    current,
    size: 10,
    alertState: filter.alertState,
    source: filter.source || undefined,
    alertLevel: filter.alertLevel || undefined,
    alertDays: filter.alertDays || undefined,
    keyword: filter.keyword.trim() || undefined
  };
}
