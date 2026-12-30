// 只接受服务端给出的业务枚举和受限编号，禁止从正文或外部 URL 推断跳转。
export type Origin = {
  source?: string;
  title?: string;
  reference?: string;
  repeatCount?: number;
  lastRepeatTime?: string;
};
export const sources = [
  { value: "MANUAL", label: "人工公告" },
  { value: "TASK", label: "任务巡检" },
  { value: "MAIL", label: "批量邮件" },
  { value: "PACKAGE", label: "每日内容包" },
  { value: "GENERATION", label: "素材生成" },
  { value: "AI", label: "AI 服务" },
  { value: "AUTO", label: "其他自动公告" }
];
export function sourceName(value?: string) {
  return (
    sources.find(s => s.value === (value || "MANUAL"))?.label ?? "自动公告"
  );
}

export function businessTarget(
  row: Origin
): { name: string; label: string; query: Record<string, string> } | null {
  const id = row.reference ?? "";
  switch (row.source) {
    case "AUTO":
      // 旧公告仅对白名单固定标题提供相同的只读指引，不据此自动合并或恢复。
      return /^YOUTUBE_AUTH:[0-9]{1,16}$/.test(id) ||
        (!id &&
          ["Google Token 已过期", "Google Token 即将过期"].includes(
            row.title ?? ""
          ))
        ? {
            name: "PublishPlatform",
            label: "核对授权",
            query: { authorization: "google" }
          }
        : null;
    case "AI":
      return {
        name: "AiProviderHealth",
        label: "查看供应商状态",
        query: /^[a-zA-Z0-9_-]{1,64}$/.test(id) ? { alertProvider: id } : {}
      };
    case "TASK":
      return /^\d{14}-[0-9a-f]{4}$/.test(id)
        ? {
            name: "OperationLog",
            label: "查看本次执行",
            query: { executionId: id }
          }
        : null;
    case "PACKAGE":
    case "GENERATION":
      return /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id))
        ? {
            name: "PublishPackage",
            label: "查看内容包",
            query: { packageId: id }
          }
        : null;
    case "MAIL":
      return /^[1-9]\d{0,18}$/.test(id) &&
        (id.length < 19 || id <= "9223372036854775807")
        ? { name: "MailSendTask", label: "查看邮件任务", query: { taskId: id } }
        : null;
    default:
      return null;
  }
}
