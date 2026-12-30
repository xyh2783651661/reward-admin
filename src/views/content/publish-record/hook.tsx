import { needsAuthorization, failureSummary } from "./failure";
import { usePageSize } from "@/hooks/usePageSize";
import { ref, reactive, computed } from "vue";
import { formatDuration } from "@/utils/format";
import { getErrorMessage, resultData } from "@/utils/error";
import { useRouter } from "vue-router";
import { useListQuerySync } from "@/hooks/useListQuerySync";
import { recordScope, drillFailures } from "./summary";
import { gotoPublishPackage, gotoPublishPlatform } from "../publish-nav";
import {
  getPublishRecordPage,
  getPublishRecordStats,
  type PublishRecordStats,
  getPublishRecordDetail
} from "@/api/publish-record";
import type { PublishRecord } from "@/api/publish-record";
import type { PublishPlatform } from "@/api/publish-package";
import { getPublishPlatformList as fetchPlatforms } from "@/api/publish-package";
import type { PaginationProps, TableColumns } from "@pureadmin/table";
import type { SearchField } from "@/components/ReSearchBar/types";

/** 结果中文标签 */
export const RECORD_STATUS_LABELS: Record<string, string> = {
  success: "成功",
  failed: "失败"
};

/** 记录来源中文标签 */
export const RECORD_SOURCE_LABELS: Record<string, string> = {
  api: "实时回写",
  replay: "事后补报"
};

/** 状态 → Tag 类型 */
export function getRecordStatusType(status?: string) {
  return status === "success" ? "success" : "danger";
}

/** 时间格式化：后端 LocalDateTime 序列化为 ISO 字符串 */
function formatDateTime(v?: string | null) {
  if (!v) return "-";
  return String(v)
    .replace("T", " ")
    .replace(/\.\d+$/, "")
    .slice(0, 19);
}

export { formatDuration };

export function usePublishRecord() {
  // ========== 列表 ==========
  const loading = ref(false);
  const loadError = ref("");
  const isFiltered = ref(false);
  const dataList = ref<PublishRecord[]>([]);
  const platforms = ref<PublishPlatform[]>([]);

  const { initialSize, saveSize } = usePageSize(10);
  const form = reactive({
    dateRange: [] as string[],
    platformCode: "",
    status: "",
    errorType: "",
    packageId: undefined as number | undefined,
    current: 1,
    size: initialSize
  });

  // 筛选与分页同步到 URL：刷新还原、链接分享；外部跳入由页面的 route watcher 处理
  const {
    hydrate,
    resetToDefaults,
    hasActiveFilters,
    syncToUrl,
    isSelfNavigation,
    hasManagedKey
  } = useListQuerySync(form, {
    keys: [
      "dateRange",
      "platformCode",
      "status",
      "errorType",
      "packageId",
      "current",
      "size"
    ],
    numberKeys: ["packageId"]
  });

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: form.size,
    currentPage: 1,
    background: true
  });

  // ========== 详情抽屉 ==========
  const detailVisible = ref(false);
  const detailLoading = ref(false);
  const detail = ref<PublishRecord | null>(null);

  const router = useRouter();

  /**
   * 当前是否被某个内容包限定。
   *
   * packageId 只来自 URL、搜索栏里没有对应控件，若不显式展示，
   * 用户会看到一份「莫名其妙变短了」的列表，且无处可清除。
   */
  const packageFilterLabel = computed(() => {
    if (!form.packageId) return "";
    const hit = dataList.value.find(r => r.packageId === form.packageId);
    const name = hit?.packageTitle || hit?.bizDate;
    return name ? `${name}（#${form.packageId}）` : `#${form.packageId}`;
  });

  function clearPackageFilter() {
    form.packageId = undefined;
    handleSearch();
  }

  function resolveFailure(row: PublishRecord) {
    if (!needsAuthorization(row)) return openPackage(row);
    if (!router.hasRoute("PublishPlatform")) return openDetail(row.id);
    detailVisible.value = false;
    void router.push({
      name: "PublishPlatform",
      query: { authorization: row.platformCode?.toLowerCase() || "account" }
    });
  }

  function openPackage(row: PublishRecord) {
    if (!row.packageId) return;
    detailVisible.value = false;
    void gotoPublishPackage(router, row.packageId, row.platformCode);
  }

  function openPlatform(platformCode?: string) {
    gotoPublishPlatform(router, platformCode);
  }

  async function loadPlatforms() {
    try {
      const { data } = await fetchPlatforms();
      platforms.value = data ?? [];
    } catch {
      platforms.value = [];
    }
  }

  /**
   * 套用 URL 带入的过滤条件。
   *
   * 来源是从内容包详情页点的「查看历史」——那里看到的是最后一次结果快照，
   * 想追问「之前失败过几次」就得带着包与平台跳过来，否则要在这边重新筛选一遍。
   */
  function applyRouteQuery() {
    // 整体覆盖而不是只叠加：页面被缓存复用时，
    // 上一次带进来的包 / 平台过滤不能残留到这一次的跳转里
    hydrate();
  }

  /**
   * 组装查询参数。
   *
   * 日期区间用 daterange 控件拿到的是 [start, end] 数组，
   * 而后端要的是平铺的 startDate / endDate 两个独立参数，在这里拆开。
   */
  function buildParams() {
    const [startDate, endDate] = form.dateRange ?? [];
    const params: Record<string, unknown> = {
      current: form.current,
      size: form.size
    };
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (form.platformCode) params.platformCode = form.platformCode;
    if (form.status) params.status = form.status;
    if (form.errorType) params.errorType = form.errorType;
    if (form.packageId) params.packageId = form.packageId;
    return params;
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;
  const stats = ref<PublishRecordStats>();
  const statsScope = ref(recordScope(form));
  const statsBusy = ref(false);
  const statsError = ref("");
  let statsSeq = 0;
  async function refreshStats() {
    const id = ++statsSeq;
    stats.value = undefined;
    statsBusy.value = true;
    statsError.value = "";
    try {
      const value = resultData(
        await getPublishRecordStats({ ...statsScope.value })
      );
      if (id === statsSeq) stats.value = value;
    } catch (e) {
      if (id === statsSeq)
        statsError.value = getErrorMessage(e, "概览加载失败");
    } finally {
      if (id === statsSeq) statsBusy.value = false;
    }
  }
  function filterFailures(filter: {
    platformCode?: string;
    errorType?: string;
  }) {
    Object.assign(form, drillFailures(statsScope.value, filter));
    void refreshAll();
  }

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    syncToUrl();
    try {
      const data = resultData(await getPublishRecordPage(buildParams()));
      if (searchId !== latestSearchId) return;
      loadError.value = "";
      isFiltered.value = hasActiveFilters();
      dataList.value = data?.records ?? [];
      pagination.total = Number(data.total);
      pagination.pageSize = Number(data.size ?? form.size);
      pagination.currentPage = Number(data.current ?? form.current);
    } catch (error) {
      if (searchId !== latestSearchId) return;
      loadError.value = getErrorMessage(error, "请检查网络或稍后重试");
      dataList.value = [];
      pagination.total = 0;
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  async function refreshAll() {
    statsScope.value = recordScope(form);
    void refreshStats();
    await onSearch();
  }

  function handleSearch() {
    if (form.status === "success") form.errorType = "";
    else if (form.errorType) form.status = "failed";
    form.current = 1;
    refreshAll();
  }

  function resetForm(formEl: any) {
    if (!formEl) return;
    formEl.resetFields();
    // packageId 只来自 URL、没有对应的搜索项，resetFields 清不掉，统一回到默认值
    resetToDefaults();
    refreshAll();
  }

  function clearFilters() {
    resetToDefaults();
    refreshAll();
  }

  function handleSizeChange(val: number) {
    saveSize(val);
    form.size = val;
    form.current = 1;
    onSearch();
  }

  function handleCurrentChange(val: number) {
    form.current = val;
    onSearch();
  }

  // 连续点开不同记录时，只展示最后点开的那条详情
  let latestDetailId = 0;
  const detailError = ref("");
  const detailId = ref<number>();

  async function openDetail(id: number) {
    const requestId = ++latestDetailId;
    detailVisible.value = true;
    detailError.value = "";
    detailId.value = id;
    detailLoading.value = true;
    detail.value = null;
    try {
      const data = resultData(await getPublishRecordDetail(id));
      if (!data) throw new Error("记录不存在");
      if (requestId !== latestDetailId) return;
      detail.value = data ?? null;
    } catch (e) {
      if (requestId !== latestDetailId) return;
      detailError.value = getErrorMessage(e, "详情加载失败");
      detail.value = null;
    } finally {
      if (requestId === latestDetailId) detailLoading.value = false;
    }
  }

  /**
   * 失败归类下拉选项。
   *
   * 取值需与后端 PublishErrorType 的 code 逐个对齐，否则筛出来永远是空列表。
   */
  const ERROR_TYPE_OPTIONS = [
    { label: "账号/登录态", value: "account" },
    { label: "执行超时", value: "timeout" },
    { label: "发布命令失败", value: "cli" },
    { label: "图片下载失败", value: "download" },
    { label: "接口异常", value: "api" },
    { label: "签名鉴权失败", value: "auth" },
    { label: "程序异常", value: "exception" },
    { label: "未归类", value: "unknown" }
  ];

  const searchFields = computed<SearchField[]>(() => [
    { prop: "dateRange", label: "业务日期", type: "daterange", width: "lg" },
    {
      prop: "platformCode",
      label: "平台",
      type: "select",
      options: platforms.value.map(p => ({ label: p.name, value: p.code }))
    },
    {
      prop: "status",
      label: "结果",
      type: "select",
      options: Object.entries(RECORD_STATUS_LABELS).map(([value, label]) => ({
        label,
        value
      }))
    },
    {
      prop: "errorType",
      label: "失败归类",
      type: "select",
      options: ERROR_TYPE_OPTIONS
    }
  ]);

  /**
   * 列按排障顺序排列：何时 → 结果 → 哪个平台 / 内容包 → 为什么失败 → 代价。
   * 来源与执行机器属于低频排障字段，默认隐藏，可在列设置中打开；完整信息在详情中查看。
   */
  const columns = computed<TableColumns[]>(() => [
    {
      label: "发布时间",
      prop: "finishedAt",
      width: 168,
      cellRenderer: ({ row }) => (
        <span class="tabular-nums">
          {formatDateTime(row.finishedAt || row.createdTime)}
        </span>
      )
    },
    {
      label: "结果",
      prop: "status",
      width: 120,
      cellRenderer: ({ row, props }) => (
        <div class="flex items-center justify-center gap-1">
          <el-tag
            size={props.size}
            type={getRecordStatusType(row.status)}
            effect="plain"
          >
            {RECORD_STATUS_LABELS[row.status] || row.status}
          </el-tag>
          {row.attemptNo > 1 ? (
            <span class="text-xs text-[var(--el-text-color-secondary)]">
              第{row.attemptNo}次
            </span>
          ) : null}
        </div>
      )
    },
    {
      label: "平台",
      prop: "platformName",
      minWidth: 120,
      cellRenderer: ({ row }) => (
        <el-link
          type="primary"
          underline={false}
          onClick={() => openPlatform(row.platformCode)}
        >
          {row.platformName || row.platformCode}
        </el-link>
      )
    },
    {
      label: "内容包",
      prop: "packageTitle",
      minWidth: 160,
      cellRenderer: ({ row }) => (
        <div class="flex flex-col leading-tight">
          {row.packageId ? (
            <el-link
              type="primary"
              underline={false}
              class="self-start"
              onClick={() => resolveFailure(row)}
            >
              {row.packageTitle || `包 ${row.packageId}`}
            </el-link>
          ) : (
            <span>-</span>
          )}
          {row.bizDate ? (
            <span class="text-xs tabular-nums text-(--el-text-color-secondary)">
              {row.bizDate}
            </span>
          ) : null}
        </div>
      )
    },
    {
      label: "失败归类",
      prop: "errorType",
      width: 120,
      cellRenderer: ({ row }) =>
        row.status === "success" ? (
          <span>-</span>
        ) : (
          <span>{row.errorTypeLabel || "-"}</span>
        )
    },
    {
      label: "原因摘要",
      prop: "message",
      minWidth: 260,
      showOverflowTooltip: true,
      cellRenderer: ({ row }) => {
        if (row.status === "success") return <span>-</span>;
        const first = row.status === "failed" ? failureSummary(row) : "";
        return (
          <span class="text-[var(--el-color-danger)]">
            {first ? first.slice(0, 80) : "（无原因信息）"}
          </span>
        );
      }
    },
    {
      label: "耗时",
      prop: "durationMs",
      sortable: true,
      width: 90,
      align: "right",
      cellRenderer: ({ row }) => (
        <span class="tabular-nums">{formatDuration(row.durationMs)}</span>
      )
    },
    {
      label: "来源",
      prop: "source",
      width: 110,
      hide: true,
      cellRenderer: ({ row, props }) => (
        <el-tag
          size={props.size}
          type={row.source === "replay" ? "warning" : "info"}
          effect="plain"
        >
          {RECORD_SOURCE_LABELS[row.source || "api"] || row.source || "api"}
        </el-tag>
      )
    },
    {
      label: "执行机器",
      prop: "clientHost",
      minWidth: 130,
      hide: true,
      cellRenderer: ({ row }) => (
        <span class="text-xs">
          {row.clientHost || "-"}
          {row.clientVersion ? ` / v${row.clientVersion}` : ""}
        </span>
      )
    },
    {
      label: "操作",
      fixed: "right",
      width: 170,
      cellRenderer: ({ row }) => (
        <div class="flex items-center justify-center gap-2">
          <el-button link type="primary" onClick={() => openDetail(row.id)}>
            详情
          </el-button>
          {row.packageId || needsAuthorization(row) ? (
            <el-button
              link
              type={row.status === "failed" ? "danger" : "primary"}
              onClick={() => resolveFailure(row)}
            >
              {needsAuthorization(row)
                ? "核对授权"
                : row.status === "failed"
                  ? "检查内容包"
                  : "查看内容包"}
            </el-button>
          ) : null}
        </div>
      )
    }
  ]);

  return {
    loading,
    loadError,
    isFiltered,
    clearFilters,
    dataList,
    columns,
    searchFields,
    form,
    pagination,
    detail,
    detailVisible,
    detailLoading,
    detailId,
    detailError,
    stats,
    statsBusy,
    statsScope,
    statsError,
    refreshStats,
    filterFailures,
    packageFilterLabel,
    clearPackageFilter,
    openPackage,
    resolveFailure,
    openPlatform,
    loadPlatforms,
    applyRouteQuery,
    isSelfNavigation,
    hasManagedKey,
    syncToUrl,
    onSearch,
    refreshAll,
    handleSearch,
    resetForm,
    handleSizeChange,
    handleCurrentChange,
    openDetail,
    formatDateTime,
    formatDuration
  };
}
