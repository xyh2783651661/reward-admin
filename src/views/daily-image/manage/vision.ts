import type { VisionStats } from "@/api/daily-image";

export function visionCoverage(stats: VisionStats) {
  return stats.total > 0
    ? ((stats.done * 100) / stats.total).toFixed(1) + "%"
    : "—";
}
export function visionFilter(value: unknown) {
  return typeof value === "string" && ["0", "1", "2"].includes(value)
    ? Number(value)
    : undefined;
}
