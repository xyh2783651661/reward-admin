import { healthMatches } from "../../provider-health-shared/health";
import { useRoute } from "vue-router";
import { getProviderLabel } from "@/constants/ai-provider";
import {
  allProviders,
  applyBatch,
  type BatchRow
} from "../../provider-health-shared/board";
import { getErrorMessage, resultData } from "@/utils/error";
import { computed, reactive, ref } from "vue";
import { message } from "@/utils/message";
import {
  formatTime,
  formatRelative,
  getStatusLabel,
  createReasonLabelGetter
} from "@/views/monitor/utils";
import { ElMessageBox } from "element-plus";
import {
  getProviderHealthPage,
  getStatsOverview,
  probeProvider,
  enableProvider,
  disableProvider,
  batchEnableProviders,
  batchDisableProviders,
  queryProviderBalance,
  batchQueryBalance
} from "@/api/ai-provider-health";
import type { HealthStatus, ProviderHealthItem, StatsOverview } from "../types";

/** 卡片视图行数据（附带行内 loading 态） */
export interface ProviderCardItem extends ProviderHealthItem {
  _probing?: boolean;
  _queryingBalance?: boolean;
  _toggling?: boolean;
}

/** 状态过滤器：all 全部 / abnormal 异常(WARN+DOWN) / 单一状态 */
export type StatusFilter =
  | "all"
  | "abnormal"
  | "DISABLED"
  | "UNKNOWN"
  | HealthStatus;

const STATUS_SEVERITY: Record<string, number> = {
  DOWN: 0,
  WARN: 1,
  SUSPENDED: 2,
  UP: 3
};

export { formatTime, formatRelative, getStatusLabel };

const REASON_LABEL_MAP: Record<string, string> = {
  OK: "正常",
  INSUFFICIENT_BALANCE: "余额不足",
  QUOTA_EXCEEDED: "配额超限",
  AUTH_FAILED: "认证失败",
  RATE_LIMIT: "频率限制",
  NETWORK_ERROR: "网络错误",
  PROVIDER_ERROR: "供应商错误",
  UNKNOWN: "原因未上报",
  UNKNOWN_ERROR: "未知错误",
  BALANCE_LOW: "余额预警"
};

export const getReasonLabel = createReasonLabelGetter(REASON_LABEL_MAP);

export function useProviderStatus() {
  const dataList = ref<ProviderCardItem[]>([]);
  const loading = ref(true);
  const loadError = ref("");
  const statsError = ref("");
  const busyRow = computed(() =>
    dataList.value.some(r => r._probing || r._toggling || r._queryingBalance)
  );
  /** 静默刷新中（首屏之后不再出骨架屏，避免卡片闪烁） */
  const refreshing = ref(false);
  const lastUpdated = ref<number | null>(null);
  const route = useRoute();
  const keyword = ref(
    typeof route.query.provider === "string" ? route.query.provider : ""
  );
  /** 勾选的 provider 名单（卡片复选框） */
  const selectedProviders = ref<string[]>([]);
  /** 统计条点击过滤 */
  const statusFilter = ref<StatusFilter>("all");
  const batchWorking = ref(false);

  const statsOverview = reactive<StatsOverview>({
    totalProviders: 0,
    upCount: 0,
    warnCount: 0,
    downCount: 0,
    suspendedCount: 0,
    enabledCount: 0,
    disabledCount: 0,
    todayCheckCount: 0,
    todayFailCount: 0,
    openAlertCount: 0
  });

  /** 异常优先排序 + 状态过滤后的卡片列表 */
  const filteredList = computed(() => {
    let list = dataList.value;
    list = list.filter(item => healthMatches(item, statusFilter.value));
    const kw = keyword.value.trim().toLowerCase();
    if (kw) {
      list = list.filter(i =>
        [i.provider, getProviderLabel(i.provider)].some(name =>
          name.toLowerCase().includes(kw)
        )
      );
    }
    return [...list].sort((a, b) => {
      if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
      const sa = STATUS_SEVERITY[a.status] ?? 9;
      const sb = STATUS_SEVERITY[b.status] ?? 9;
      if (sa !== sb) return sa - sb;
      return (b.failCount ?? 0) - (a.failCount ?? 0);
    });
  });

  const selectedCount = computed(() => selectedProviders.value.length);

  function toggleStatusFilter(filter: StatusFilter) {
    statusFilter.value = statusFilter.value === filter ? "all" : filter;
  }

  function toggleSelect(provider: string) {
    const idx = selectedProviders.value.indexOf(provider);
    if (idx >= 0) selectedProviders.value.splice(idx, 1);
    else selectedProviders.value.push(provider);
  }

  function clearSelection() {
    selectedProviders.value = [];
  }

  function selectAllVisible() {
    selectedProviders.value = filteredList.value.map(i => i.provider);
  }

  // 探测 / 启停 / 搜索都会刷新概览，只采纳最后一次请求的结果
  let latestStatsId = 0;

  async function loadStats() {
    const statsId = ++latestStatsId;
    try {
      const { data } = await getStatsOverview<StatsOverview>();
      if (statsId !== latestStatsId) return;
      if (!data) throw new Error("概览数据为空");
      Object.assign(statsOverview, data);
      statsError.value = "";
    } catch (error) {
      if (statsId !== latestStatsId) return;
      statsError.value = getErrorMessage(error, "加载统计概览失败");
    }
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    if (lastUpdated.value == null) loading.value = true;
    refreshing.value = true;
    try {
      const rows = await allProviders(
        async current =>
          resultData(
            await getProviderHealthPage<ProviderHealthItem>({
              current,
              size: 100
            })
          ),
        () => searchId === latestSearchId
      );
      if (searchId !== latestSearchId) return;
      loadError.value = "";
      dataList.value = rows.map(item => ({
        ...item,
        _probing: false,
        _queryingBalance: false,
        _toggling: false
      }));
      // 清理已不存在的勾选项
      const names = new Set(dataList.value.map(i => i.provider));
      selectedProviders.value = selectedProviders.value.filter(p =>
        names.has(p)
      );
      await loadStats();
      if (searchId === latestSearchId) lastUpdated.value = Date.now();
    } catch (error) {
      if (searchId !== latestSearchId) return;
      loadError.value = getErrorMessage(error, "来源加载失败");
    } finally {
      if (searchId === latestSearchId) {
        loading.value = false;
        refreshing.value = false;
      }
    }
  }

  async function onProbe(row: ProviderCardItem) {
    if (
      busyRow.value ||
      batchWorking.value ||
      refreshing.value ||
      loadError.value
    )
      return message("来源操作中或数据未更新，请刷新后重试", {
        type: "warning"
      });
    row._probing = true;
    try {
      const data = resultData(
        await probeProvider<ProviderHealthItem>(row.provider)
      );
      if (!data?.provider) throw new Error("服务未返回最新状态，请刷新确认");
      Object.assign(row, data);
      message(`探测完成：${row.provider} ${getStatusLabel(row.status)}`, {
        type: row.status === "UP" ? "success" : "warning"
      });
      loadStats();
    } catch (error) {
      console.error("探测失败", error);
      message(getErrorMessage(error, "探测失败"), { type: "error" });
    } finally {
      row._probing = false;
    }
  }

  async function onToggleEnable(row: ProviderCardItem) {
    if (
      busyRow.value ||
      batchWorking.value ||
      refreshing.value ||
      loadError.value
    )
      return message("来源操作中或数据未更新，请刷新后重试", {
        type: "warning"
      });
    const action = row.enabled ? "禁用" : "启用";
    row._toggling = true;
    try {
      await ElMessageBox.confirm(
        `确认${action}供应商 ${row.provider}？`,
        "提示",
        {
          confirmButtonText: "确定",
          cancelButtonText: "取消",
          type: "warning"
        }
      );

      const api = row.enabled ? disableProvider : enableProvider;
      const data = resultData(await api<ProviderHealthItem>(row.provider));
      if (!data?.provider) throw new Error("服务未返回最新状态，请刷新确认");
      Object.assign(row, data);
      message(`${action}成功`, { type: "success" });
      loadStats();
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        console.error(`${action}失败`, error);
        message(getErrorMessage(error, `${action}失败`), { type: "error" });
      }
    } finally {
      row._toggling = false;
    }
  }

  async function onQueryBalance(row: ProviderCardItem) {
    if (
      busyRow.value ||
      batchWorking.value ||
      refreshing.value ||
      loadError.value
    )
      return message("来源操作中或数据未更新，请刷新后重试", {
        type: "warning"
      });
    row._queryingBalance = true;
    try {
      resultData(await queryProviderBalance(row.provider));
      message("余额查询完成", { type: "success" });
      await onSearch();
    } catch (error) {
      console.error("查询余额失败", error);
      message(getErrorMessage(error, "查询余额失败"), { type: "error" });
    } finally {
      row._queryingBalance = false;
    }
  }

  async function runBatch(action: "enable" | "disable" | "balance") {
    if (refreshing.value || busyRow.value || loadError.value)
      return message("请等待来源列表刷新成功后操作", { type: "warning" });
    await applyBatch(
      action,
      selectedProviders,
      batchWorking,
      filteredList.value,
      selected => {
        const providers = selected;
        if (action === "enable")
          return batchEnableProviders<BatchRow[]>(providers);
        if (action === "disable")
          return batchDisableProviders<BatchRow[]>(providers);
        return batchQueryBalance<BatchRow[]>(providers);
      },
      onSearch
    );
  }

  return {
    loading,
    loadError,
    statsError,
    refreshing,
    lastUpdated,
    keyword,
    canRefresh: computed(
      () => !busyRow.value && !batchWorking.value && !refreshing.value
    ),
    dataList,
    filteredList,
    statsOverview,
    statusFilter,
    selectedProviders,
    selectedCount,
    batchWorking,
    toggleStatusFilter,
    toggleSelect,
    clearSelection,
    selectAllVisible,
    onSearch,
    onProbe,
    onToggleEnable,
    onQueryBalance,
    runBatch
  };
}
