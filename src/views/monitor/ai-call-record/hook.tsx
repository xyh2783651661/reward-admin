import { getErrorMessage } from "@/utils/error";
import dayjs from "dayjs";
import { copyTextToClipboard } from "@pureadmin/utils";
import { reactive, ref, toRaw, type Ref, onMounted, computed } from "vue";
import type { LocationQuery } from "vue-router";
import { useListQuerySync } from "@/hooks/useListQuerySync";
import { addDialog } from "@/components/ReDialog";
import { message } from "@/utils/message";
import { formatDuration } from "@/utils/format";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import DocumentCopy from "~icons/ep/document-copy";
import type { PaginationProps } from "@pureadmin/table";
import type { SearchField } from "@/components/ReSearchBar/types";
import { useDownload } from "@/hooks/useDownload";
import {
  getAiCallRecordDetail,
  getAiCallRecordPage,
  exportAiCallRecords,
  getAiCallRecordOptions
} from "@/api/system";
import Detail from "./detail.vue";
import type {
  AiCallRecordDetail,
  AiCallRecordPageItem,
  AiCallRecordPageReq,
  AiCallRecordStatus
} from "./types";
import { getStatusType } from "./status";

function formatTime(value?: string | null) {
  return value ? dayjs(value).format("YYYY-MM-DD HH:mm:ss") : "-";
}

function getCostType(value?: number | null) {
  if (value == null) return "info";
  if ((value ?? 0) <= 1000) return "success";
  if ((value ?? 0) <= 3000) return "warning";
  return "danger";
}

/** 供应商未回带模型名（常见于失败调用或早期记录）时，实际模型单元格显示占位符 */
function normalizeModel(value?: string | null) {
  return `${value ?? ""}`.trim();
}

/**
 * 渲染「供应商实际返回的模型」。
 *
 * 与请求模型不一致时标黄并给出提示：供应商做了别名解析、版本重定向或静默降级，
 * 意味着计费口径 / 模型能力 / 输出风格都可能与配置预期不同。
 * 供应商未回带（失败调用、或不回传 model 的兼容层）时显示「-」，区别于空值。
 */
function renderActualModel(row: AiCallRecordPageItem) {
  const actual = normalizeModel(row.actualModel);
  if (!actual) return <span>-</span>;

  const requested = normalizeModel(row.remoteModel);
  const drifted =
    !!requested && actual.toLowerCase() !== requested.toLowerCase();

  return (
    <el-tooltip
      content={
        drifted
          ? `与请求模型「${requested}」不一致：供应商做了别名解析或降级`
          : "与请求模型一致"
      }
      placement="top"
    >
      <el-tag size="small" type={drifted ? "warning" : "info"} effect="plain">
        {actual}
      </el-tag>
    </el-tooltip>
  );
}

function copyTraceId(value: string) {
  copyTextToClipboard(value)
    ? message("TraceId 已复制", { type: "success" })
    : message("复制失败", { type: "error" });
}

function buildRequest(form: Record<string, any>): AiCallRecordPageReq {
  const payload: AiCallRecordPageReq = {
    current: Number(form.current || 1),
    size: Number(form.size || 10)
  };

  const mappings: Array<keyof Omit<AiCallRecordPageReq, "current" | "size">> = [
    "bizType",
    "bizId",
    "model",
    "templateName",
    "status",
    "finishReason",
    "operator",
    "traceId",
    "actualModel",
    "billingModel"
  ];

  mappings.forEach(key => {
    const value = `${form[key] ?? ""}`.trim();
    if (value) payload[key] = value as never;
  });

  const idValue = `${form.id ?? ""}`.trim();
  if (idValue) payload.id = Number(idValue);

  if (Array.isArray(form.requestTime) && form.requestTime.length === 2) {
    payload.requestTime = [form.requestTime[0], form.requestTime[1]];
  }

  return payload;
}

// 分析页按自然日下钻，列表统一用 requestTime，同步后清空筛选不会再带回原日期。
function normalizeCallQuery({ startDate, endDate, ...query }: LocationQuery) {
  if (
    !query.requestTime &&
    typeof startDate === "string" &&
    startDate &&
    typeof endDate === "string" &&
    endDate
  ) {
    query.requestTime = [startDate + " 00:00:00", endDate + " 23:59:59"];
  }
  return query;
}

export function useAiCallRecord(_tableRef?: Ref) {
  const form = reactive({
    id: "",
    bizType: "",
    bizId: "",
    model: "",
    templateName: "",
    status: "",
    finishReason: "",
    operator: "",
    traceId: "",
    actualModel: "",
    billingModel: "",
    requestTime: [] as string[],
    current: 1,
    size: 10
  });

  // 筛选与分页同步到 URL：支持从数据分析中心下钻、刷新还原与链接分享
  const { syncToUrl, resetToDefaults, hasActiveFilters } = useListQuerySync(
    form,
    {
      keys: [
        "id",
        "bizType",
        "bizId",
        "model",
        "templateName",
        "status",
        "finishReason",
        "operator",
        "traceId",
        "actualModel",
        "billingModel",
        "requestTime",
        "current",
        "size"
      ],
      normalizeQuery: normalizeCallQuery,
      onExternalChange: () => onSearch()
    }
  );

  const dataList = ref<AiCallRecordPageItem[]>([]);
  const loading = ref(true);
  const loadError = ref("");
  const isFiltered = ref(false);
  const { loading: exportLoading, runExport } = useDownload();

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: 10,
    currentPage: 1,
    background: true
  });

  const statusOptions = ref<Array<{ value: any; label: string }>>([]);

  function statusLabel(status?: AiCallRecordStatus) {
    const raw = `${status ?? ""}`;
    if (!raw) return "-";
    const hit = statusOptions.value.find(
      option => `${option.value}`.toUpperCase() === raw.toUpperCase()
    );
    return hit?.label || raw;
  }

  /**
   * 列按排障顺序排列：何时 → 结果 → 哪个业务 → 哪个模型 → 代价 → 为什么失败 → 如何追踪。
   * 低频字段（请求模型、结束原因、重试、调用模式、预览）默认隐藏，可在列设置中打开；
   * 完整内容统一在详情中查看。
   */
  const columns: TableColumnList = [
    {
      label: "ID",
      prop: "id",
      width: 80,
      align: "right"
    },
    {
      label: "创建时间",
      prop: "createdTime",
      width: 168,
      cellRenderer: ({ row }) => (
        <span class="tabular-nums">{formatTime(row.createdTime)}</span>
      )
    },
    {
      label: "状态",
      prop: "status",
      width: 96,
      cellRenderer: ({ row, props }) => (
        <el-tag
          size={props.size}
          type={getStatusType(row.status)}
          effect="plain"
        >
          {statusLabel(row.status)}
        </el-tag>
      )
    },
    {
      label: "业务",
      prop: "bizType",
      minWidth: 180,
      cellRenderer: ({ row }) => (
        <div class="flex flex-col leading-tight">
          <span>{row.bizType || "-"}</span>
          {row.bizId ? (
            <span class="text-xs text-(--el-text-color-secondary)">
              {row.bizId}
            </span>
          ) : null}
        </div>
      )
    },
    {
      label: "模板名称",
      prop: "templateName",
      minWidth: 180,
      formatter: ({ templateName }) => templateName || "-"
    },
    {
      label: "供应商",
      prop: "model",
      minWidth: 140,
      formatter: ({ provider, model }) => provider || model || "-"
    },
    {
      // 供应商自报的实际服务模型。与请求模型不一致说明供应商做了别名解析或
      // 静默降级——计费口径与模型能力都可能与预期不同，列表里必须能一眼看出。
      label: "实际模型",
      prop: "actualModel",
      minWidth: 220,
      // 单元格自带说明 tooltip，关闭表格级溢出提示避免两层叠加
      showOverflowTooltip: false,
      cellRenderer: ({ row }) => renderActualModel(row)
    },
    {
      label: "耗时",
      prop: "costTimeMs",
      width: 96,
      align: "right",
      cellRenderer: ({ row }) =>
        row.costTimeMs == null ? (
          <span>未记录</span>
        ) : (
          <span
            class="tabular-nums"
            style={{ color: `var(--el-color-${getCostType(row.costTimeMs)})` }}
            title={`${row.costTimeMs.toLocaleString()} ms`}
          >
            {formatDuration(row.costTimeMs)}
          </span>
        )
    },
    {
      label: "Tokens",
      prop: "totalTokens",
      width: 110,
      align: "right",
      cellRenderer: ({ row }) =>
        row.totalTokens == null ? (
          <span>-</span>
        ) : (
          <el-tooltip
            placement="top"
            content={`Prompt ${row.promptTokens ?? "-"} / Response ${row.responseTokens ?? "-"}`}
          >
            <span class="tabular-nums">{row.totalTokens.toLocaleString()}</span>
          </el-tooltip>
        )
    },
    {
      label: "错误信息",
      prop: "errorMessage",
      minWidth: 220,
      cellRenderer: ({ row }) =>
        row.errorMessage ? (
          <span class="text-(--el-color-danger)">{row.errorMessage}</span>
        ) : (
          <span>-</span>
        )
    },
    {
      label: "TraceId",
      prop: "traceId",
      minWidth: 200,
      cellRenderer: ({ row }) =>
        row.traceId ? (
          <div class="flex items-center gap-1 min-w-0">
            <span
              onDblclick={() => copyTraceId(row.traceId)}
              title={row.traceId}
              class="truncate font-mono text-xs"
            >
              {row.traceId}
            </span>
            <el-button
              link
              type="primary"
              size="small"
              aria-label="复制 TraceId"
              title="复制 TraceId"
              icon={useRenderIcon(DocumentCopy)}
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                copyTraceId(row.traceId);
              }}
            />
          </div>
        ) : (
          <span>-</span>
        )
    },
    {
      label: "操作人",
      prop: "operator",
      minWidth: 100,
      formatter: ({ operator }) => operator || "-"
    },
    {
      label: "请求模型",
      prop: "remoteModel",
      minWidth: 160,
      hide: true,
      formatter: ({ remoteModel }) => remoteModel || "-"
    },
    {
      label: "结束原因",
      prop: "finishReason",
      minWidth: 120,
      hide: true,
      formatter: ({ finishReason }) => finishReason || "-"
    },
    {
      label: "重试",
      prop: "retryCount",
      width: 80,
      align: "right",
      hide: true,
      formatter: ({ retryCount }) =>
        retryCount != null ? `${retryCount}` : "-"
    },
    {
      label: "调用模式",
      prop: "streamMode",
      width: 96,
      hide: true,
      formatter: ({ streamMode }) => (streamMode === 1 ? "流式" : "同步")
    },
    {
      label: "Prompt 预览",
      prop: "promptPreview",
      minWidth: 260,
      hide: true,
      formatter: ({ promptPreview }) => promptPreview || "-"
    },
    {
      label: "Response 预览",
      prop: "responsePreview",
      minWidth: 260,
      hide: true,
      formatter: ({ responsePreview }) => responsePreview || "-"
    },
    {
      label: "操作",
      fixed: "right",
      width: 80,
      slot: "operation"
    }
  ];

  /**
   * 导出当前筛选条件下的 AI 调用记录。
   *
   * 复用 buildRequest 后删掉分页参数：后端按「筛选条件 + 行数上限」导出，
   * 带上 current/size 只会导出当前这一页。
   */
  function exportExcel() {
    const payload = buildRequest(toRaw(form));
    delete payload.current;
    delete payload.size;
    return runExport(
      () => exportAiCallRecords(payload),
      () => `AI调用记录_${dayjs().format("YYYY-MM-DD_HH-mm-ss")}.xlsx`
    );
  }

  function handleSizeChange(val: number) {
    form.size = val;
    form.current = 1;
    onSearch();
  }

  function handleCurrentChange(val: number) {
    form.current = val;
    onSearch();
  }

  async function onDetail(row: AiCallRecordPageItem) {
    try {
      const { data } = await getAiCallRecordDetail<AiCallRecordDetail>(row.id);

      addDialog({
        title: `AI 调用详情${row.bizType ? ` - ${row.bizType}` : ""}`,
        fullscreen: true,
        hideFooter: true,
        contentRenderer: () => Detail,
        props: {
          record: data
        }
      });
    } catch (error) {
      console.error("加载 AI 调用详情失败", error);
      message("加载 AI 调用详情失败", { type: "error" });
    }
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    syncToUrl();

    try {
      const payload = buildRequest(toRaw(form));
      const { data } = await getAiCallRecordPage<AiCallRecordPageItem>(payload);
      if (searchId !== latestSearchId) return;

      loadError.value = "";
      isFiltered.value = hasActiveFilters();
      dataList.value = data.records ?? [];
      pagination.total = data.total ?? 0;
      pagination.pageSize = data.size ?? form.size;
      pagination.currentPage = data.current ?? form.current;
    } catch (error) {
      if (searchId !== latestSearchId) return;
      console.error("加载 AI 调用记录失败", error);
      loadError.value = getErrorMessage(error, "请检查网络或稍后重试");
      dataList.value = [];
      pagination.total = 0;
      message("加载 AI 调用记录失败", { type: "error" });
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  function resetForm(formEl) {
    if (!formEl) return;
    formEl.resetFields();
    clearFilters();
  }

  function clearFilters() {
    resetToDefaults();
    onSearch();
  }

  async function loadStatusOptions() {
    try {
      const { data } = await getAiCallRecordOptions();
      statusOptions.value = data?.statusOptions ?? [];
    } catch (e) {
      message(getErrorMessage(e, "加载状态选项失败"), { type: "error" });
    }
  }

  // 搜索区字段配置
  const searchFields = computed<SearchField[]>(() => [
    {
      prop: "id",
      label: "记录ID",
      type: "input",
      placeholder: "请输入记录ID",
      width: "sm"
    },
    {
      prop: "bizType",
      label: "业务类型",
      type: "input",
      placeholder: "请输入业务类型"
    },
    {
      prop: "status",
      label: "状态",
      type: "select",
      options: statusOptions.value,
      filterable: true,
      allowCreate: true,
      width: "sm"
    },
    {
      prop: "finishReason",
      label: "结束原因",
      type: "select",
      filterable: true,
      allowCreate: true,
      options: [
        { value: "length", label: "输出截断 (length)" },
        { value: "stop", label: "正常结束 (stop)" },
        { value: "completed", label: "已完成 (completed)" }
      ]
    },
    {
      prop: "bizId",
      label: "业务ID",
      type: "input",
      placeholder: "请输入业务ID"
    },
    {
      prop: "model",
      label: "供应商",
      type: "input",
      placeholder: "请输入供应商"
    },
    {
      prop: "billingModel",
      label: "计价模型",
      type: "input",
      placeholder: "精确匹配计价模型"
    },
    {
      prop: "templateName",
      label: "模板名称",
      type: "input",
      placeholder: "请输入模板名称",
      width: "lg"
    },
    {
      prop: "operator",
      label: "操作人",
      type: "input",
      placeholder: "请输入操作人",
      width: "sm"
    },
    {
      prop: "traceId",
      label: "TraceId",
      type: "input",
      placeholder: "请输入 TraceId",
      width: "lg"
    },
    {
      prop: "actualModel",
      label: "实际模型",
      type: "input",
      placeholder: "按供应商实际返回的模型筛选"
    },
    {
      prop: "requestTime",
      label: "请求时间",
      type: "datetimerange",
      shortcuts: true,
      valueFormat: "YYYY-MM-DD HH:mm:ss"
    }
  ]);

  onMounted(() => {
    loadStatusOptions();
  });

  return {
    form,
    loading,
    loadError,
    isFiltered,
    clearFilters,
    columns,
    dataList,
    pagination,
    statusOptions,
    searchFields,
    onSearch,
    onDetail,
    resetForm,
    exportExcel,
    exportLoading,
    handleSizeChange,
    handleCurrentChange
  };
}
