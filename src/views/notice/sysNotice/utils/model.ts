import type { FormItemProps } from "./types";

export const stages = [
  { key: "all", label: "全部公告", tone: "primary" },
  { key: "draft", label: "草稿", tone: "info" },
  { key: "scheduled", label: "待生效", tone: "warning" },
  { key: "online", label: "展示中", tone: "success" },
  { key: "expired", label: "已下线", tone: "info" },
  { key: "withdrawn", label: "已撤回", tone: "danger" }
] as const;
export const platforms = [
  { label: "Web", value: 1, type: "primary" },
  { label: "Android", value: 2, type: "success" },
  { label: "iOS", value: 4, type: "warning" },
  { label: "小程序", value: 8, type: "danger" }
] as const;

export function platformBits(value: FormItemProps["platformMask"]) {
  return Array.isArray(value)
    ? value.reduce((a, n) => a | Number(n), 0)
    : Number(value) || 0;
}
export function targets(value: FormItemProps["platformMask"]) {
  const mask = platformBits(value);
  return platforms.filter(p => (p.value & mask) !== 0);
}
export function editor(
  row?: FormItemProps,
  copy = false
): FormItemProps & { platformMask: number[] } {
  const source = copy ? undefined : row;
  return {
    id: source?.id,
    version: source?.version,
    status: source?.status ?? 0,
    title: row?.title ?? "",
    content: row?.content ?? "",
    priority: row?.priority ?? 5,
    noticeType: row?.noticeType ?? 2,
    platformMask: row
      ? targets(row.platformMask || 15).map(it => it.value)
      : [1],
    minVersion: row?.minVersion ?? "",
    publishTime: source?.publishTime || "",
    offlineTime: source?.offlineTime || ""
  };
}
export function payload(row: FormItemProps) {
  return {
    ...row,
    title: row.title.trim(),
    content: row.content.trim(),
    minVersion: row.minVersion?.trim() || "",
    platformMask: platformBits(row.platformMask),
    publishTime: row.publishTime || null,
    offlineTime: row.offlineTime || null,
    clearPublishTime: !row.publishTime,
    clearOfflineTime: !row.offlineTime
  };
}
export function stageLabel(key?: string) {
  return stages.find(it => it.key === key)?.label || "未知";
}
export function noticeIssue(row: FormItemProps) {
  if (!row.title?.trim() || !row.content?.trim()) return "请填写公告标题和正文";
  if (!platformBits(row.platformMask)) return "请至少选择一个投放平台";
  if (
    row.publishTime &&
    row.offlineTime &&
    row.offlineTime.replace("T", " ") <= row.publishTime.replace("T", " ")
  )
    return "下线时间必须晚于发布时间";
  return "";
}
export function fieldsChanged(before?: FormItemProps, after?: FormItemProps) {
  if (!before || !after) return [];
  const fields = {
    title: "标题",
    content: "正文",
    platformMask: "目标平台",
    minVersion: "最低版本",
    priority: "优先级",
    noticeType: "公告类型",
    publishTime: "发布时间",
    offlineTime: "下线时间",
    status: "发布状态"
  };
  return Object.entries(fields)
    .filter(
      ([key]) =>
        (before[key as keyof FormItemProps] ?? "") !==
        (after[key as keyof FormItemProps] ?? "")
    )
    .map(([, label]) => label);
}
