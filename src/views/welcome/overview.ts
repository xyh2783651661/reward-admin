import type { HealthLightStatus, WorkbenchHealthLight } from "@/api/workbench";

export function healthSummary(
  lights: WorkbenchHealthLight[],
  loading: boolean,
  error: string
): { status: HealthLightStatus; text: string } {
  if (loading) return { status: "unknown", text: "正在检查运行状态" };
  if (error || !lights.length)
    return { status: "unknown", text: "运行状态暂不可用" };
  const count = (status: HealthLightStatus) =>
    lights.filter(item => item.status === status).length;
  if (count("down")) return { status: "down", text: `${count("down")} 项异常` };
  if (count("warn"))
    return { status: "warn", text: `${count("warn")} 项需关注` };
  if (count("unknown")) return { status: "unknown", text: "部分状态未知" };
  if (count("idle"))
    return { status: "idle", text: `${count("idle")} 项暂无样本` };
  return count("up") === lights.length
    ? { status: "up", text: "系统运行正常" }
    : { status: "unknown", text: "部分状态未知" };
}
