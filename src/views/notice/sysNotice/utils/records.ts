import type { FormItemProps } from "./types";

export const operations: Record<string, string> = {
  CREATE: "新增",
  AUTO_PUBLISH: "自动发布",
  AUTO_REPEAT: "重复合并",
  ALERT_START: "开始处理",
  ALERT_RESOLVE: "标记已解决",
  ALERT_IGNORE: "忽略告警",
  ALERT_REOPEN: "重新打开",
  ALERT_RECOVER: "自动恢复",
  UPDATE: "编辑",
  PUBLISH: "发布",
  WITHDRAW: "撤回",
  DELETE: "删除"
};
export const outcomes: Record<string, string> = {
  PUSH_OK: "全部写入",
  PUSH_PARTIAL: "部分失败",
  PUSH_FAILED: "推送失败",
  PUSH_EMPTY: "无人在线"
};
export type Kind = "operations" | "signals" | "readers";
export interface Entry {
  id?: string | number;
  noticeId?: string | number;
  operator?: string;
  action?: string;
  time?: string;
  before?: FormItemProps;
  after?: FormItemProps;
  signal?: {
    operationId?: string | number;
    action: string;
    version?: number;
    sent: number;
    failed: number;
    interrupted: boolean;
    elapsedMs: number;
  };
  userId?: string | number;
  version?: number;
  current?: boolean;
  firstTime?: string;
  readTime?: string;
}
export function recordFilter(noticeId = "") {
  return {
    noticeId,
    action: "",
    operator: "",
    source: "",
    dates: [] as string[] | null,
    userId: "",
    scope: "all"
  };
}
export function recordQuery(
  kind: Kind,
  current: number,
  filters: ReturnType<typeof recordFilter>
) {
  const noticeId = filters.noticeId.trim() || undefined;
  const userId = filters.userId.trim() || undefined;
  const valid = (v: string) =>
    /^[1-9]\d{0,18}$/.test(v) && (v.length < 19 || v <= "9223372036854775807");
  if (noticeId && !valid(noticeId)) throw new Error("请输入有效的公告 ID");
  if (kind === "readers") {
    if (!noticeId) throw new Error("请输入要查看的公告 ID");
    if (userId && !valid(userId)) throw new Error("请输入有效的账号 ID");
    return { current, noticeId, userId, scope: filters.scope };
  }
  return {
    current,
    noticeId,
    action: filters.action || undefined,
    ...(filters.source ? { source: filters.source } : {}),
    operator:
      kind === "operations" ? filters.operator.trim() || undefined : undefined,
    from: filters.dates?.[0],
    to: filters.dates?.[1]
  };
}
export function recordLabel(row: Entry) {
  if (row.action === "CREATE" && Number(row.after?.status) === 1)
    return "新增并发布（历史记录）";
  return (
    operations[row.action] || outcomes[row.action] || row.action || "未知操作"
  );
}

export const alertStates = [
  { key: "PENDING", label: "待处理", tone: "danger" },
  { key: "PROCESSING", label: "处理中", tone: "warning" },
  { key: "RESOLVED", label: "已解决", tone: "success" },
  { key: "IGNORED", label: "已忽略", tone: "info" },
  { key: "RECOVERED", label: "自动恢复", tone: "success" }
] as const;
export function alertMeta(state: string) {
  return alertStates.find(item => item.key === state);
}
export function handlingActions(state: string) {
  if (state === "PENDING")
    return ["ALERT_START", "ALERT_RESOLVE", "ALERT_IGNORE"];
  if (state === "PROCESSING") return ["ALERT_RESOLVE", "ALERT_IGNORE"];
  return ["RESOLVED", "RECOVERED", "IGNORED"].includes(state)
    ? ["ALERT_REOPEN"]
    : [];
}
