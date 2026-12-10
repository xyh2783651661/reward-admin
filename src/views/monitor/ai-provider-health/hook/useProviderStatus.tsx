import { getErrorMessage } from "@/utils/error";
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
export type StatusFilter = "all" | "abnormal" | HealthStatus;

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
  UNKNOWN_ERROR: "未知错误",
  BALANCE_LOW: "余额预警"
};

export const getReasonLabel = createReasonLabelGetter(REASON_LABEL_MAP);

export function useProviderStatus() {
  const dataList = ref<ProviderCardItem[]>([]);
  const loading = ref(true);
  /** 静默刷新中（首屏之后不再出骨架屏，避免卡片闪烁） */
  const refreshing = ref(false);
  const lastUpdated = ref<number | null>(null);
  const keyword = ref("");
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
    if (statusFilter.value === "abnormal") {
      list = list.filter(i => i.status === "WARN" || i.status === "DOWN");
    } else if (statusFilter.value !== "all") {
      list = list.filter(i => i.status === statusFilter.value);
    }
    const kw = keyword.value.trim().toLowerCase();
    if (kw) {
      list = list.filter(i => i.provider.toLowerCase().includes(kw));
    }
    return [...list].sort((a, b) => {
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
      Object.assign(statsOverview, data);
    } catch (error) {
      if (statsId !== latestStatsId) return;
      message(getErrorMessage(error, "加载统计概览失败"), { type: "error" });
    }
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    if (lastUpdated.value == null) loading.value = true;
    refreshing.value = true;
    try {
      // 供应商数量有限，卡片看板一次性拉取全部��复用分页接口，size 放大）
      const { data } = await getProviderHealthPage<ProviderHealthItem>({
        current: 1,
        size: 100
      });
      if (searchId !== latestSearchId) return;
      dataList.value = (data.records ?? []).map(item => ({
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
      lastUpdated.value = Date.now();
    } catch (error) {
      if (searchId !== latestSearchId) return;
      console.error("加载供应商健康数据失败", error);
      // 静默刷新失败时保留已有卡片，只提示错误
      if (lastUpdated.value == null) dataList.value = [];
      message("加载供应商健康数据失败", { type: "error" });
    } finally {
      if (searchId === latestSearchId) {
        loading.value = false;
        refreshing.value = false;
      }
    }
  }

  async function onProbe(row: ProviderCardItem) {
    row._probing = true;
    try {
      const { data } = await probeProvider<ProviderHealthItem>(row.provider);
      Object.assign(row, data);
      message(`探测完成：${row.provider} ${getStatusLabel(row.status)}`, {
        type: row.status === "UP" ? "success" : "warning"
      });
      loadStats();
    } catch (error) {
      console.error("探测失败", error);
      message("探测失败", { type: "error" });
    } finally {
      row._probing = false;
    }
  }

  async function onToggleEnable(row: ProviderCardItem) {
    const action = row.enabled ? "禁用" : "启用";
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
      row._toggling = true;
      const api = row.enabled ? disableProvider : enableProvider;
      const { data } = await api<ProviderHealthItem>(row.provider);
      Object.assign(row, data);
      message(`${action}成功`, { type: "success" });
      loadStats();
    } catch (error) {
      if (error !== "cancel") {
        console.error(`${action}失败`, error);
        message(`${action}失败`, { type: "error" });
      }
    } finally {
      row._toggling = false;
    }
  }

  async function onQueryBalance(row: ProviderCardItem) {
    row._queryingBalance = true;
    try {
      await queryProviderBalance(row.provider);
      message("余额查询完成", { type: "success" });
      onSearch();
    } catch (error) {
      console.error("查询余额失败", error);
      message("查询余额失败", { type: "error" });
    } finally {
      row._queryingBalance = false;
    }
  }

  async function runBatch(
    action: "enable" | "disable" | "balance"
  ): Promise<void> {
    if (!selectedProviders.value.length) {
      message("请先勾选供应商", { type: "warning" });
      return;
    }
    const labelMap = {
      enable: "批量启用",
      disable: "批量禁用",
      balance: "批量查余额"
    } as const;
    const label = labelMap[action];
    try {
      if (action !== "balance") {
        await ElMessageBox.confirm(
          `确认对已选 ${selectedProviders.value.length} 个供应商执行「${label}」？`,
          "提示",
          {
            confirmButtonText: "确定",
            cancelButtonText: "取消",
            type: "warning"
          }
        );
      }
      batchWorking.value = true;
      const providers = [...selectedProviders.value];
      if (action === "enable") await batchEnableProviders(providers);
      else if (action === "disable") await batchDisableProviders(providers);
      else await batchQueryBalance(providers);
      message(`${label}成功`, { type: "success" });
      clearSelection();
      onSearch();
    } catch (error) {
      if (error !== "cancel") {
        console.error(`${label}失败`, error);
        message(`${label}失败`, { type: "error" });
      }
    } finally {
      batchWorking.value = false;
    }
  }

  return {
    loading,
    refreshing,
    lastUpdated,
    keyword,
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
