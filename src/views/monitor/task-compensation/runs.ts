import type { CompensationRun } from "@/api/task";
const labels: Record<string, string> = {
  CHECKING: "检查依赖",
  QUEUED: "已提交",
  RUNNING: "执行中",
  SUCCESS: "执行成功",
  FAILED: "执行失败",
  ERROR: "触发异常",
  LOCKED: "未获锁，未执行",
  TIMEOUT: "超时",
  PARTIAL_SUCCESS: "部分成功",
  DEPENDENCY_FAILED: "依赖未满足",
  NOT_FOUND: "任务不可用",
  UNVERIFIED: "未收到执行状态"
};
export function runLabel(run: CompensationRun) {
  if (!run.ended)
    return run.status === "CHECKING" || run.status === "QUEUED"
      ? labels[run.status]
      : "执行中";
  return labels[run.status] ?? "状态未知";
}
export function isRunning(runs: CompensationRun[], code: string) {
  return runs.some(r => r.code === code && !r.ended);
}
