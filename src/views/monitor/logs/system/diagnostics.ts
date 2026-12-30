export type Payload = {
  metadataOnly?: boolean;
  requestHeaders?: unknown;
  requestBody?: unknown;
  responseHeaders?: unknown;
  responseBody?: unknown;
  methodParams?: unknown;
  methodResult?: unknown;
  exceptionType?: unknown;
  exceptionMessage?: unknown;
  exceptionStackTrace?: unknown;
};

export function payloadTabs(item: Payload) {
  const tabs: { name: keyof Payload; title: string; data: unknown }[] = [];
  function add(name: keyof Payload, title: string) {
    const data = item[name];
    if (data == null || data === "") return;
    if (
      typeof data === "object" &&
      Object.keys(data).length === 0 &&
      name !== "methodResult"
    )
      return;
    tabs.push({ name, title, data });
  }
  if (!item.metadataOnly) add("exceptionMessage", "异常信息");
  add("exceptionType", "异常类型");
  if (item.metadataOnly) return tabs;
  add("exceptionStackTrace", "异常堆栈");
  add("responseBody", "HTTP 响应体");
  add("methodResult", "方法返回值");
  add("requestBody", "HTTP 请求体");
  add("methodParams", "方法入参");
  add("responseHeaders", "响应头");
  add("requestHeaders", "请求头");
  return tabs;
}

export function canLookupTrace(id?: string) {
  return !!id && /^[a-z\d_-]{1,64}$/i.test(id);
}

type TraceRow = {
  uri?: string;
  method?: string;
  createdTime?: string;
  success?: boolean;
  status?: string;
  timeCost?: number;
  startTime?: string;
  taskName?: string;
  provider?: string;
  remoteModel?: string;
  costTimeMs?: number;
  sourceKey?: string;
  briefDate?: string;
  itemCount?: number;
};

const sections = [
  ["accessLogs", "访问请求"],
  ["taskLogs", "任务执行"],
  ["aiCallRecords", "AI 调用"],
  ["fetchRecords", "内容抓取"],
  ["briefs", "晨报"]
] as const;

const statuses: Record<string, string> = {
  SUCCESS: "成功",
  FAILED: "失败",
  FAIL: "失败",
  ERROR: "异常",
  TIMEOUT: "超时",
  PARTIAL_SUCCESS: "部分成功",
  SKIPPED: "已跳过",
  LOCKED: "已锁定",
  CANCELLED: "已取消",
  WAITING: "等待中",
  RUNNING: "执行中"
};

export function traceGroups(data: Record<string, unknown>, traceId: string) {
  if (data?.traceId !== traceId) throw new Error("链路标识不匹配");
  return sections
    .map(([key, title]) => {
      const records = data[key];
      if (!Array.isArray(records)) throw new Error("链路数据不完整");
      const rows = records.map((r: TraceRow) => {
        const status =
          r.status ??
          (r.success == null ? "" : r.success ? "SUCCESS" : "FAILED");
        const cost = r.timeCost ?? r.costTimeMs;
        const name = [
          r.method,
          r.uri,
          r.taskName,
          r.provider,
          r.remoteModel,
          r.sourceKey,
          r.briefDate
        ]
          .filter(Boolean)
          .join(" ");
        return {
          name: name || title,
          status: Object.hasOwn(statuses, status)
            ? statuses[status]
            : status || "未知",
          failed: ["FAIL", "FAILED", "TIMEOUT", "ERROR"].includes(status),
          info: [
            r.createdTime ?? r.startTime,
            cost == null ? "" : cost + " ms",
            r.itemCount == null ? "" : r.itemCount + " 条"
          ]
            .filter(Boolean)
            .join(" · ")
        };
      });
      return { key, title, rows };
    })
    .filter(section => section.rows.length);
}
