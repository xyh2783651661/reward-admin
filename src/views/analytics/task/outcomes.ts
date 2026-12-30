import type {
  AnalyticsTaskOverview,
  ImageArchive,
  PartialTaskDetail,
  TaskStats
} from "@/api/analytics";
import type { TaskLogStatus } from "@/api/logs";

type Counts = { success: number; partial?: number; fail?: number };

export function completed(row: Counts) {
  if (row.partial == null || row.fail == null) return null;
  return row.success + row.partial + row.fail;
}

export function completedRate(row: Counts) {
  const count = completed(row);
  return count ? Math.round((row.success * 1000) / count) / 10 : null;
}

export function taskTotals(data?: AnalyticsTaskOverview | null) {
  if (!data) return null;
  const counts = {
    success: data.successCount,
    partial: data.partialCount,
    fail: data.failCount
  };
  return { count: completed(counts), rate: completedRate(counts) };
}

export function statusCounts(data: AnalyticsTaskOverview) {
  const entries: [TaskLogStatus, number | undefined][] = [
    [
      "FAILED",
      data.timeoutCount == null
        ? undefined
        : Math.max(0, data.failCount - data.timeoutCount)
    ],
    ["TIMEOUT", data.timeoutCount],
    ["PARTIAL_SUCCESS", data.partialCount],
    ["LOCKED", data.lockedCount],
    ["SKIPPED", data.skippedCount],
    ["CANCELLED", data.cancelledCount],
    ["RUNNING", data.runningCount],
    ["WAITING", data.waitingCount],
    ["SUCCESS", data.successCount]
  ];
  return entries
    .filter(([, count]) => count != null)
    .map(([status, count]) => ({ status, count }));
}

export function issueStatus(row: TaskStats): TaskLogStatus {
  if (row.partial > 0 && row.partial >= row.fail) return "PARTIAL_SUCCESS";
  return row.timeout && row.timeout >= row.fail - row.timeout
    ? "TIMEOUT"
    : "FAILED";
}

export function archiveGap(row: ImageArchive) {
  if (row.archivedCount == null || !row.targetCount) return null;
  return Math.max(row.targetCount - row.archivedCount, 0);
}

export function businessIssues(row: PartialTaskDetail) {
  const parts: string[] = [];
  if (row.failedCount)
    parts.push(
      "业务失败 " +
        row.failedCount +
        (row.totalCount ? " / " + row.totalCount : "")
    );
  if (row.skippedCount) parts.push("跳过 " + row.skippedCount);
  if (row.pushFailedCount) parts.push("推送失败 " + row.pushFailedCount);
  return (
    parts.join(" · ") || (row.failedStepCount ? "查看失败步骤" : "查看执行日志")
  );
}
