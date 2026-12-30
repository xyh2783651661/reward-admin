import type { LocationQuality } from "@/api/logs";

export const locationOptions = [
  { value: "LOCATED", label: "已定位", key: "located" },
  { value: "UNKNOWN", label: "未知", key: "unknown" },
  { value: "LOCAL", label: "本地", key: "local" },
  { value: "MISSING", label: "缺少 IP", key: "missing" }
] as const;

export function validQuality(data: LocationQuality) {
  return Boolean(
    data?.startTime &&
    data?.endTime &&
    locationOptions.every(
      ({ key }) => Number.isSafeInteger(data[key]) && data[key] >= 0
    )
  );
}

export function locationRate(data: LocationQuality) {
  if (!validQuality(data)) return "—";
  const total = data.located + data.unknown;
  if (!total) return "—";
  if (!data.unknown) return "100%";
  const rate = (100 * data.located) / total;
  return rate > 99.95
    ? ">99.9%"
    : rate > 0 && rate < 0.05
      ? "<0.1%"
      : rate.toFixed(1) + "%";
}

export function locationScope(data: LocationQuality, status: string) {
  return {
    current: 1,
    requestTime: [data.startTime, data.endTime],
    locationStatus: status
  };
}
