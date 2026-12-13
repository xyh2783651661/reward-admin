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
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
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
