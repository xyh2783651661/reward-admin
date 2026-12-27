import {
  allProviders,
  applyBatch,
  type BatchRow
} from "../../provider-health-shared/board";
import { getErrorMessage, resultData } from "@/utils/error";
import { computed, reactive, ref, onMounted } from "vue";
import { message } from "@/utils/message";
import {
  formatTime,
  formatRelative,
  getStatusLabel,
  createReasonLabelGetter
} from "@/views/monitor/utils";
import { ElMessageBox } from "element-plus";
import {
  getGeoProviderHealthPage,
  getGeoProviderStatsOverview,
  getGeoProviderDropdownOptions,
  probeGeoProvider,
  enableGeoProvider,
  disableGeoProvider,
  resetGeoProviderCircuit,
  batchEnableGeoProviders,
  batchDisableGeoProviders,
  batchResetGeoProviders
} from "@/api/geo-provider-health";
import type {
  GeoProviderHealthItem,
  GeoProviderStatsOverview,
  GeoProviderDropdownOptions
} from "../types";

export interface ProviderCardItem extends GeoProviderHealthItem {
  _probing?: boolean;
  _resetting?: boolean;
  _toggling?: boolean;
}

// 状态过滤器
export type StatusFilter =
  | "all"
  | "abnormal"
  | "UP"
  | "WARN"
  | "DOWN"
  | "SUSPENDED";

const STATUS_SEVERITY: Record<string, number> = {
  DOWN: 0,
  WARN: 1,
  SUSPENDED: 2,
  UP: 3
};

export { formatTime, formatRelative, getStatusLabel };

const REASON_LABEL_MAP: Record<string, string> = {
  OK: "正常",
  RATE_LIMIT: "频率限制",
  QUOTA_EXCEEDED: "配额超限",
  AUTH_FAILED: "认证失败",
  NETWORK_ERROR: "网络错误",
  PROVIDER_ERROR: "供应商错误",
  NO_RESULT: "无结果",
  UNKNOWN_ERROR: "未知错误"
};

export const getReasonLabel = createReasonLabelGetter(REASON_LABEL_MAP);

import { poolLabel as getPoolLabel } from "../../provider-health-shared/trends";
export { getPoolLabel };

export function useGeoProviderStatus() {
  const dataList = ref<ProviderCardItem[]>([]);
  const loading = ref(true);
  const loadError = ref("");
  const statsError = ref("");
  const busyRow = computed(() =>
    dataList.value.some(r => r._probing || r._toggling || r._resetting)
  );
  /** 静默刷新中（首屏之后不再出骨架屏，避免卡片闪烁） */
  const refreshing = ref(false);
  const lastUpdated = ref<number | null>(null);
  const keyword = ref("");
  const selectedProviders = ref<{ poolName?: string; provider: string }[]>([]);
  const statusFilter = ref<StatusFilter>("all");
  const batchWorking = ref(false);

  const statsOverview = reactive<GeoProviderStatsOverview>({
    totalProviders: 0,
    upCount: 0,
    warnCount: 0,
    downCount: 0,
    suspendedCount: 0,
    enabledCount: 0,
    disabledCount: 0,
    todayCheckCount: 0,
    todayFailCount: 0,
    openAlertCount: 0,
    countsByPool: []
  });

  const dropdownOptions = reactive<GeoProviderDropdownOptions>({
    pools: [],
    providers: [],
    healthStatusList: [],
    failureReasonList: [],
    checkTypeList: [],
    checkStatusList: [],
    alertTypeList: [],
    alertLevelList: [],
    alertStatusList: []
  });

  const filteredList = computed(() => {
    let list = dataList.value;
    if (statusFilter.value === "abnormal") {
      list = list.filter(i => i.status === "WARN" || i.status === "DOWN");
    } else if (statusFilter.value !== "all") {
      list = list.filter(i => i.status === statusFilter.value);
    }
    const kw = keyword.value.trim().toLowerCase();
    if (kw) {
      list = list.filter(i =>
        `${i.provider} ${i.poolName ?? ""} ${getPoolLabel(i.poolName)}`
          .toLowerCase()
          .includes(kw)
      );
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

  function toggleSelect(provider: string, poolName?: string) {
    const idx = selectedProviders.value.findIndex(
      p => p.provider === provider && p.poolName === poolName
    );
    if (idx >= 0) selectedProviders.value.splice(idx, 1);
    else selectedProviders.value.push({ poolName, provider });
  }

  function clearSelection() {
    selectedProviders.value = [];
  }

  function selectAllVisible() {
    selectedProviders.value = filteredList.value.map(i => ({
      poolName: i.poolName,
      provider: i.provider
    }));
  }

  // 探测 / 启停 / 搜索都会刷新概览，只采纳最后一次请求的结果
  let latestStatsId = 0;

  async function loadStats() {
    const statsId = ++latestStatsId;
    try {
      const { data } =
        await getGeoProviderStatsOverview<GeoProviderStatsOverview>();
      if (statsId !== latestStatsId) return;
      if (!data) throw new Error("概览数据为空");
      Object.assign(statsOverview, data);
      statsError.value = "";
    } catch (error) {
      if (statsId !== latestStatsId) return;
      statsError.value = getErrorMessage(error, "加载统计概览失败");
    }
  }

  async function loadDropdown() {
    try {
      const { data } =
        await getGeoProviderDropdownOptions<GeoProviderDropdownOptions>();
      Object.assign(dropdownOptions, data);
    } catch (error) {
      message(getErrorMessage(error, "加载下拉字典失败"), { type: "error" });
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
            await getGeoProviderHealthPage<GeoProviderHealthItem>({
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
        _resetting: false,
        _toggling: false
      }));
      // clean selections
      const names = new Set(
        dataList.value.map(i => `${i.poolName}|${i.provider}`)
      );
      selectedProviders.value = selectedProviders.value.filter(p =>
        names.has(`${p.poolName}|${p.provider}`)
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
        await probeGeoProvider<GeoProviderHealthItem>(
          row.poolName as string,
          row.provider
        )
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
        `确认${action}来源 ${row.poolName}/${row.provider}？`,
        "提示",
        { confirmButtonText: "确定", cancelButtonText: "取消", type: "warning" }
      );

      const api = row.enabled ? disableGeoProvider : enableGeoProvider;
      const data = resultData(
        await api<GeoProviderHealthItem>(row.poolName as string, row.provider)
      );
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

  async function onReset(row: ProviderCardItem) {
    if (
      busyRow.value ||
      batchWorking.value ||
      refreshing.value ||
      loadError.value
    )
      return message("来源操作中或数据未更新，请刷新后重试", {
        type: "warning"
      });
    row._resetting = true;
    try {
      await ElMessageBox.confirm(
        `确认重置 ${row.poolName}/${row.provider} 的熔断状态？`,
        "提示",
        {
          confirmButtonText: "确定",
          cancelButtonText: "���消",
          type: "warning"
        }
      );

      const data = resultData(
        await resetGeoProviderCircuit<GeoProviderHealthItem>(
          row.poolName as string,
          row.provider
        )
      );
      if (!data?.provider) throw new Error("服务未返回最新状态，请刷新确认");
      Object.assign(row, data);
      message("熔断已重置", { type: "success" });
      loadStats();
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        console.error("重置熔断失败", error);
        message(getErrorMessage(error, "重置熔断失败"), { type: "error" });
      }
    } finally {
      row._resetting = false;
    }
  }

  async function runBatch(action: "enable" | "disable" | "reset") {
    if (refreshing.value || busyRow.value || loadError.value)
      return message("请等待来源列表刷新成功后操作", { type: "warning" });
    await applyBatch(
      action,
      selectedProviders,
      batchWorking,
      filteredList.value,
      selected => {
        const providers = selected.map(row => ({
          provider: row.provider,
          poolName: row.poolName as string
        }));
        if (action === "enable")
          return batchEnableGeoProviders<BatchRow[]>(providers);
        if (action === "disable")
          return batchDisableGeoProviders<BatchRow[]>(providers);
        return batchResetGeoProviders<BatchRow[]>(providers);
      },
      onSearch
    );
  }

  onMounted(() => {
    loadDropdown();
  });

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
    runBatch,
    onReset,
    getPoolLabel
  };
}
