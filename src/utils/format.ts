import dayjs from "dayjs";

/** 空值显示占位符，null/undefined/空字符串统一返回 "-" */
export function emptyText(value: unknown): string {
  if (!value || value === "") return "-";
  return String(value);
}

/**
 * 毫秒 → 人类可读耗时，列表里统一口径：
 * <1s 显示 ms，<1min 显示两位小数秒，更长显示 "Xm Ys"。
 */
export function formatDuration(ms?: number | null): string {
  if (ms == null || Number.isNaN(ms)) return "-";
  if (ms < 999.5) return `${Math.round(ms)} ms`;
  if (ms < 59_995) return `${(ms / 1000).toFixed(2)} s`;
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

/** 安全格式化日期，空值返回 "-" */
export function formatDate(
  value: string | null | undefined,
  format = "YYYY-MM-DD HH:mm:ss"
): string {
  if (!value) return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format(format) : "-";
}
