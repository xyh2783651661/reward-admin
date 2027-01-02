import { getErrorMessage } from "@/utils/error";
import dayjs from "dayjs";
import { useDiagnosticDetail } from "./useDiagnosticDetail";
import { reactive, ref, computed, onMounted, toRaw, type Ref } from "vue";
import { message } from "@/utils/message";
import { useDownload } from "@/hooks/useDownload";
import { ElMessageBox } from "element-plus";
import type { PaginationProps } from "@pureadmin/table";
import {
  getAlertRecordPage,
  getAlertRecordDetail,
  exportAlertRecord,
  resolveAlert,
  batchResolveAlerts,
  getDropdownOptions
} from "@/api/ai-provider-health";
import type {
  AlertRecordItem,
  DropdownOptions,
  AlertRecordPageReq
} from "../types";

export function formatTime(value?: string | null) {
  return value ? dayjs(value).format("YYYY-MM-DD HH:mm:ss") : "-";
}

export const ALERT_TYPE_LABELS: Record<string, string> = {
  PROVIDER_UNAVAILABLE: "供应商不可用",
  PROVIDER_RECOVERED: "供应商已恢复",
  ALL_PROVIDERS_DOWN: "所有供应商不可用",
  BALANCE_LOW: "余额不足预警"
};

export function getAlertLevelType(level?: string) {
  if (level === "INFO") return "info";
  if (level === "WARN") return "warning";
  if (level === "ERROR") return "danger";
  if (level === "CRITICAL") return "danger";
  return "info";
}

function buildRequest(form: Record<string, any>): AlertRecordPageReq {
  const payload: AlertRecordPageReq = {
    current: Number(form.current || 1),
    size: Number(form.size || 10)
  };

  const stringFields = ["provider", "alertType", "alertLevel", "status"];
  stringFields.forEach(key => {
    const value = `${form[key] ?? ""}`.trim();
    if (value) payload[key] = value as never;
  });

  if (Array.isArray(form.createdTime) && form.createdTime.length === 2) {
    payload.createdTime = [form.createdTime[0], form.createdTime[1]];
  }

  return payload;
}

export function useAlertRecord(_tableRef?: Ref, initialProvider?: string) {
  const form = reactive({
    provider: initialProvider || "",
    alertType: "",
    alertLevel: "",
    status: "",
    createdTime: [] as string[],
    current: 1,
    size: 10
  });

  const dataList = ref<AlertRecordItem[]>([]);
  const loading = ref(true);
  /** 表格勾选行 */
  const selectedRows = ref<AlertRecordItem[]>([]);

  /** 详情抽屉 */
  const { drawerVisible, drawerItem, detailLoading, detailError, openDetail } =
    useDiagnosticDetail<AlertRecordItem>(getAlertRecordDetail);
  const drawerIndex = computed(() =>
    drawerItem.value
      ? dataList.value.findIndex(i => i.id === drawerItem.value!.id)
      : -1
  );

  /** 勾选中的 OPEN 告警 */
  const selectedOpenRows = computed(() =>
    selectedRows.value.filter(row => row.status === "OPEN")
  );

  const hasAdvancedFilters = computed(
    () => Boolean(form.alertType) || Boolean(form.alertLevel)
  );

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: 10,
    currentPage: 1,
    background: true
  });

  const dropdownOptions = reactive<DropdownOptions>({
    providers: [],
    healthStatusList: [],
    failureReasonList: [],
    checkTypeList: [],
    checkStatusList: [],
    alertTypeList: [],
    alertLevelList: [],
    alertStatusList: []
  });

  const columns: TableColumnList = [
    {
      type: "selection",
      width: 50,
      align: "left",
      selectable: (row: AlertRecordItem) => row.status === "OPEN"
    },
    {
      label: "供应商",
      prop: "provider",
      minWidth: 110
    },
    {
      label: "告警类型",
      prop: "alertType",
      minWidth: 140,
      formatter: ({ alertType }) => ALERT_TYPE_LABELS[alertType] || alertType
    },
    {
      label: "级别",
      prop: "alertLevel",
      minWidth: 90,
      cellRenderer: ({ row, props }) => (
        <el-tag
          size={props.size}
          type={getAlertLevelType(row.alertLevel)}
          effect={row.alertLevel === "CRITICAL" ? "dark" : "plain"}
        >
          {row.alertLevel}
        </el-tag>
      )
    },
    {
      label: "状态",
      prop: "status",
      minWidth: 90,
      cellRenderer: ({ row, props }) => (
        <el-tag
          size={props.size}
          type={row.status === "OPEN" ? "danger" : "success"}
          effect="plain"
        >
          {row.status === "OPEN" ? "未解决" : "已解决"}
        </el-tag>
      )
    },
    {
      label: "标题",
      prop: "title",
      minWidth: 200
    },
    {
      label: "发送次数",
      prop: "sentCount",
      minWidth: 90
    },
    {
      label: "最后告警",
      prop: "lastSentTime",
      minWidth: 165,
      formatter: ({ lastSentTime }) => formatTime(lastSentTime)
    },
    {
      label: "操作",
      fixed: "right",
      width: 100,
      slot: "operation"
    }
  ];

  function handleSizeChange(val: number) {
    form.size = val;
    form.current = 1;
    onSearch();
  }

  function handleCurrentChange(val: number) {
    form.current = val;
    onSearch();
  }

  function handleSelectionChange(rows: AlertRecordItem[]) {
    selectedRows.value = rows;
  }

  function navigateDetail(delta: number) {
    const next = drawerIndex.value + delta;
    if (next >= 0 && next < dataList.value.length) {
      openDetail(dataList.value[next]);
    }
  }

  /** OPEN 行左侧描边 */
  function rowClassName({ row }: { row: AlertRecordItem }) {
    if (row.status !== "OPEN") return "alert-row-resolved";
    return row.alertLevel === "CRITICAL" || row.alertLevel === "ERROR"
      ? "alert-row-open is-severe"
      : "alert-row-open";
  }

  async function loadDropdownOptions() {
    try {
      const { data } = await getDropdownOptions<DropdownOptions>();
      Object.assign(dropdownOptions, data);
    } catch (error) {
      message(getErrorMessage(error, "加载下拉选项失败"), { type: "error" });
    }
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    try {
      const payload = buildRequest(toRaw(form));
      const { data } = await getAlertRecordPage<AlertRecordItem>(payload);
      if (searchId !== latestSearchId) return;

      dataList.value = data.records ?? [];
      pagination.total = data.total ?? 0;
      pagination.pageSize = data.size ?? form.size;
      pagination.currentPage = data.current ?? form.current;
      selectedRows.value = [];
    } catch (error) {
      if (searchId !== latestSearchId) return;
      console.error("加载告警记录失败", error);
      dataList.value = [];
      pagination.total = 0;
      message("加载告警记录失败", { type: "error" });
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  async function onResolve(row: AlertRecordItem) {
    try {
      await ElMessageBox.confirm(
        `确认解决告警「${row.title || row.provider}」？`,
        "提示",
        {
          confirmButtonText: "确定",
          cancelButtonText: "取消",
          type: "warning"
        }
      );

      const { data } = await resolveAlert<AlertRecordItem>(row.id);
      const listed = dataList.value.find(item => item.id === row.id);
      if (listed) Object.assign(listed, data);
      if (drawerItem.value?.id === row.id) {
        drawerItem.value = {
          ...drawerItem.value,
          ...data,
          content: drawerItem.value.content
        };
      }
      message("告警已解决", { type: "success" });
      onSearch();
    } catch (error) {
      if (error !== "cancel") {
        console.error("解决告警失败", error);
        message("解决告警失败", { type: "error" });
      }
    }
  }

  /** 批量解决：优先勾选行；未勾选时回退为当前页全部 OPEN */
  async function onBatchResolve() {
    try {
      const targets = selectedOpenRows.value.length
        ? selectedOpenRows.value
        : dataList.value.filter(item => item.status === "OPEN");
      if (!targets.length) {
        message("没有未解决的告警", { type: "warning" });
        return;
      }

      const scope = selectedOpenRows.value.length ? "已勾选" : "当前页";
      await ElMessageBox.confirm(
        `确认解决${scope} ${targets.length} 条未解决告警？`,
        "提示",
        {
          confirmButtonText: "确定",
          cancelButtonText: "取消",
          type: "warning"
        }
      );

      const providers = [...new Set(targets.map(item => item.provider))];
      const { data } = await batchResolveAlerts<number>(providers);
      message(`成功解决 ${data} 条告警`, { type: "success" });
      onSearch();
    } catch (error) {
      if (error !== "cancel") {
        console.error("批量解决告警失败", error);
        message("批量解决告警失败", { type: "error" });
      }
    }
  }

  const { loading: exportLoading, runExport } = useDownload();

  async function onExport() {
    const payload = buildRequest(toRaw(form));
    delete payload.current;
    delete payload.size;

    await runExport(
      () => exportAlertRecord(payload),
      () => `告警记录_${dayjs().format("YYYY-MM-DD_HH-mm-ss")}.xlsx`
    );
  }

  function resetForm(formEl) {
    if (!formEl) return;
    formEl.resetFields();
    form.provider = "";
    form.alertType = "";
    form.alertLevel = "";
    form.current = 1;
    form.size = 10;
    onSearch();
  }

  onMounted(() => {
    loadDropdownOptions();
  });

  return {
    form,
    loading,
    columns,
    dataList,
    pagination,
    dropdownOptions,
    selectedRows,
    selectedOpenRows,
    drawerVisible,
    detailLoading,
    detailError,
    drawerItem,
    drawerIndex,
    hasAdvancedFilters,
    openDetail,
    navigateDetail,
    rowClassName,
    handleSelectionChange,
    onSearch,
    exportLoading,
    onExport,
    onResolve,
    onBatchResolve,
    resetForm,
    handleSizeChange,
    handleCurrentChange
  };
}
