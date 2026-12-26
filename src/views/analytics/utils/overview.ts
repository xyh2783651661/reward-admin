import type {
  AnalyticsAccessOverview,
  AnalyticsAiOverview,
  AnalyticsMailOverview,
  AnalyticsPublishOverview,
  AnalyticsTaskOverview
} from "@/api/analytics";
import { formatNumber } from "./format";
import { ratioPercent, sum } from "./series";

interface Sources {
  ai: AnalyticsAiOverview | null;
  access: AnalyticsAccessOverview | null;
  task: AnalyticsTaskOverview | null;
  publish: AnalyticsPublishOverview | null;
  mail: AnalyticsMailOverview | null;
}

interface FailureGroup {
  name: string;
  failed: number;
  total: number | null;
}

interface ModuleStats {
  key: keyof Sources;
  label: string;
  volume: number | null;
  volumeUnit: string;
  failCount: number | null;
  volumeSeries: number[];
  dimension: string;
  groups: FailureGroup[];
  groupFailures?: number;
  note: string;
}

function moduleRow(stats: ModuleStats) {
  const { volume, failCount } = stats;
  return {
    ...stats,
    loaded: volume !== null,
    failRate:
      volume !== null && failCount !== null
        ? ratioPercent(failCount, volume)
        : null,
    groupFailures: stats.groupFailures ?? failCount ?? 0
  };
}

export type ModuleRow = ReturnType<typeof moduleRow>;

export function buildOverviewRows({
  ai,
  access,
  task,
  publish,
  mail
}: Sources) {
  const uploads = publish?.uploadStats ?? [];
  return [
    moduleRow({
      key: "ai",
      label: "AI 调用",
      volume: ai?.totalCalls ?? null,
      volumeUnit: "次调用",
      failCount: ai?.failCount ?? null,
      volumeSeries: ai?.monthlyTrend.map(i => i.total) ?? [],
      dimension: "模型",
      groups: (ai?.modelStats ?? []).map(i => ({
        name: i.model,
        failed: i.fail,
        total: i.total
      })),
      note: "按模型统计调用记录，失败占比以全部失败调用为分母。"
    }),
    moduleRow({
      key: "access",
      label: "访问行为",
      volume: access?.effectiveRequests ?? null,
      volumeUnit: "次有效请求",
      failCount: access?.failCount ?? null,
      volumeSeries: access?.dailyTrend.map(i => i.effective) ?? [],
      dimension: "接口",
      groups: (access?.failApis ?? []).map(i => ({
        name: i.uri,
        failed: i.failCount,
        total: i.total
      })),
      note: "不含轮询。接口仅返回失败次数最多的 10 项，排序只在这些接口内进行。"
    }),
    moduleRow({
      key: "task",
      label: "任务执行",
      volume: task?.totalTasks ?? null,
      volumeUnit: "次执行",
      failCount: task?.failCount ?? null,
      volumeSeries: task?.monthlyTrend.map(i => i.total) ?? [],
      dimension: "任务",
      groups: (task?.taskStats ?? []).map(i => ({
        name: i.taskName,
        failed: i.fail,
        total: i.total
      })),
      note: task
        ? `部分成功 ${formatNumber(task.partialCount)} 次，其他状态 ${formatNumber(task.totalTasks - task.successCount - task.partialCount - task.failCount)} 次，均未计入失败。`
        : ""
    }),
    moduleRow({
      key: "publish",
      label: "发布链路",
      volume: publish?.totalPackages ?? null,
      volumeUnit: "个内容包",
      failCount: publish?.failedCount ?? null,
      volumeSeries:
        publish?.packageDailyTrend?.map(i => i.published + i.failed) ?? [],
      dimension: "上传平台",
      // 一份内容包可以上传多次，不能用内容包失败数计算平台占比。
      groupFailures: sum(uploads.map(i => i.failed)),
      groups: uploads.map(i => ({
        name: i.platformCode,
        failed: i.failed,
        total: i.total
      })),
      note: publish
        ? `总览统计全部内容包，其他状态 ${formatNumber(publish.totalPackages - publish.publishedCount - publish.failedCount)} 个。下表按平台统计上传记录，同一内容包可多次上传。`
        : ""
    }),
    moduleRow({
      key: "mail",
      label: "邮件运营",
      volume: mail?.totalSent ?? null,
      volumeUnit: "封邮件",
      failCount: mail?.failCount ?? null,
      volumeSeries: mail?.monthlyTrend.map(i => i.total) ?? [],
      dimension: "失败原因",
      groups: (mail?.failReasons ?? []).map(i => ({
        name: i.reason,
        failed: i.count,
        total: null
      })),
      note: mail
        ? `其他状态 ${formatNumber(mail.totalSent - mail.successCount - mail.failCount)} 封未计入失败。仅返回前 10 种原因，占比按全部失败邮件计算。`
        : ""
    })
  ];
}

export type FailureOrder = "count" | "rate";

export function rankFailures(row: ModuleRow, order: FailureOrder) {
  return row.groups
    .filter(g => g.failed > 0)
    .map(g => ({
      ...g,
      name: g.name?.trim() || "未记录",
      rate: g.total === null ? null : ratioPercent(g.failed, g.total),
      share: ratioPercent(g.failed, row.groupFailures)
    }))
    .sort((a, b) => {
      if (order === "rate" && a.rate !== b.rate)
        return (b.rate ?? -1) - (a.rate ?? -1);
      return b.failed - a.failed;
    });
}
