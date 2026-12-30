import { dayWindow } from "@/utils/dayWindow";
import { usePageSize } from "@/hooks/usePageSize";
import ReStatusTag from "@/components/ReStatusTag/index.vue";
import { getErrorMessage, resultData } from "@/utils/error";
import dayjs from "dayjs";
import Detail from "./detail.vue";
import { message } from "@/utils/message";
import { addDialog } from "@/components/ReDialog";
import type { PaginationProps } from "@pureadmin/table";
import { type Ref, reactive, ref, onMounted, computed } from "vue";
import { useRoute } from "vue-router";
import type { SearchField } from "@/components/ReSearchBar/types";
import { useCopyToClipboard } from "@pureadmin/utils";
import {
  getSystemLogsList,
  getSystemLogsDetail,
  getAccessLogsFilterOptions
} from "@/api/system";
import { getAccessLogOptions } from "@/api/logs";
import { locationOptions, locationScope } from "./location";
import type { LocationQuality } from "@/api/logs";
import Info from "~icons/ri/question-line";

export function useSystemLog(_tableRef: Ref) {
  // 支持从数据分析中心下钻：读取 URL query 预填筛选条件
  const route = useRoute();
  const queryText = (key: string) =>
    typeof route.query[key] === "string" ? (route.query[key] as string) : "";

  const { initialSize, saveSize } = usePageSize(10);
  const form = reactive({
    traceId: queryText("traceId"),
    module: "",
    method: "",
    uri: queryText("uri"),
    ip: queryText("ip"),
    locationStatus: "",
    ipLocation: queryText("ipLocation"),
    browserType: "",
    description: "",
    success: queryText("success"),
    action: "",
    resourceType: "",
    resourceId: "",
    bizType: "",
    bizId: "",
    operatorId: "",
    operatorName: "",
    requestTime: dayWindow(route.query),
    effectiveOnly: queryText("effectiveOnly") === "true",
    current: 1,
    size: initialSize
  });
  const dataList = ref([]);
  const loading = ref(true);
  const loadError = ref("");
  const { copied, update } = useCopyToClipboard();
  const optionsLoading = ref(false);
  const successOptions = ref<{ value: string; label: string }[]>([]);

  const filterOptions = ref({
    modules: [] as string[],
    methods: [] as string[],
    actions: [] as string[],
    resourceTypes: [] as string[],
    bizTypes: [] as string[],
    operatorNames: [] as string[],
    ipLocations: [] as string[],
    browserTypes: [] as string[]
  });

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: form.size,
    currentPage: 1,
    background: true
  });

  const columns: TableColumnList = [
    {
      label: "ID",
      prop: "id",
      minWidth: 90
    },
    {
      label: "所属模块",
      prop: "module",
      minWidth: 100
    },
    {
      label: "TraceId",
      headerRenderer: () => (
        <span class="flex-c">
          TraceId
          <iconifyIconOffline
            icon={Info}
            class="ml-1 cursor-help"
            v-tippy={{ content: "双击 TraceId 可快速复制" }}
          />
        </span>
      ),
      prop: "traceId",
      minWidth: 180
    },
    {
      label: "请求接口",
      headerRenderer: () => (
        <span class="flex-c">
          请求接口
          <iconifyIconOffline
            icon={Info}
            class="ml-1 cursor-help"
            v-tippy={{
              content: "双击下面请求接口进行拷贝"
            }}
          />
        </span>
      ),
      prop: "uri",
      minWidth: 140
    },
    {
      label: "请求时间",
      prop: "createdTime",
      minWidth: 180,
      formatter: ({ createdTime }) =>
        dayjs(createdTime).format("YYYY-MM-DD HH:mm:ss")
    },
    {
      label: "状态",
      prop: "status",
      minWidth: 100,
      cellRenderer: ({ row, props }) => (
        <ReStatusTag active={!!row.success} preset="result" size={props.size} />
      )
    },
    {
      label: "请求描述",
      prop: "description",
      minWidth: 140
    },
    {
      label: "操作类型",
      prop: "action",
      minWidth: 120
    },
    {
      label: "资源类型",
      prop: "resourceType",
      minWidth: 120
    },
    {
      label: "资源ID",
      prop: "resourceId",
      minWidth: 120
    },
    {
      label: "业务类型",
      prop: "bizType",
      minWidth: 120
    },
    {
      label: "业务ID",
      prop: "bizId",
      minWidth: 120
    },
    {
      label: "操作人",
      prop: "operatorName",
      minWidth: 120
    },
    {
      label: "请求方法",
      prop: "method",
      minWidth: 140
    },
    {
      label: "IP 地址",
      prop: "ip",
      minWidth: 100
    },
    {
      label: "地点",
      prop: "ipLocation",
      minWidth: 140
    },
    {
      label: "请求来源",
      prop: "client",
      minWidth: 140
    },
    {
      label: "设备类型",
      prop: "deviceType",
      minWidth: 100
    },
    {
      label: "操作系统",
      prop: "osType",
      minWidth: 100
    },
    {
      label: "浏览器类型",
      prop: "browserType",
      minWidth: 100
    },
    {
      label: "请求耗时",
      prop: "timeCost",
      sortable: true,
      minWidth: 100,
      cellRenderer: ({ row, props }) => (
        <el-tag
          size={props.size}
          type={row.timeCost < 1000 ? "success" : "warning"}
          effect="plain"
        >
          {row.timeCost} ms
        </el-tag>
      )
    },
    {
      label: "操作",
      fixed: "right",
      slot: "operation"
    }
  ];

  function handleSizeChange(val: number) {
    saveSize(val);
    form.size = val;
    form.current = 1; // 切换 pageSize 时重置到第一页
    onSearch();
  }

  function handleCurrentChange(val: number) {
    form.current = val;
    onSearch();
  }

  /** 双击快速复制请求接口或 TraceId */
  function handleCellDblclick(row, { property }) {
    if (!["uri", "traceId"].includes(property)) return;
    const value = row?.[property] ?? "";
    if (!value) return;
    update(value);
    copied.value
      ? message(`${value} 已拷贝`, { type: "success" })
      : message("拷贝失败", { type: "warning" });
  }

  let detailSeq = 0;
  async function onDetail(row) {
    const id = ++detailSeq;
    try {
      const data = resultData(await getSystemLogsDetail(row.id));
      if (id !== detailSeq) return;
      if (!data) throw new Error("日志明细不存在或已清理");
      addDialog({
        title: "系统日志详情",
        fullscreen: true,
        hideFooter: true,
        contentRenderer: () => Detail,
        props: {
          data: [data]
        }
      });
    } catch (e) {
      if (id === detailSeq)
        message(getErrorMessage(e, "加载访问明细失败"), { type: "error" });
    }
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    try {
      const data = resultData(
        await getSystemLogsList({ ...form, compact: true })
      );
      if (searchId !== latestSearchId) return;
      loadError.value = "";
      dataList.value = data.records;
      pagination.total = data?.total ?? 0;
      pagination.pageSize = data?.size ?? pagination.pageSize;
      pagination.currentPage = data?.current ?? pagination.currentPage;
    } catch (e) {
      if (searchId !== latestSearchId) return;
      loadError.value = getErrorMessage(e, "日志加载失败");
      dataList.value = [];
      pagination.total = 0;
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  async function loadFilterOptions() {
    optionsLoading.value = true;
    try {
      const [accessOpts, successOpts] = await Promise.all([
        getAccessLogsFilterOptions(),
        getAccessLogOptions()
      ]);
      filterOptions.value = {
        modules: accessOpts.data?.modules ?? [],
        methods: accessOpts.data?.methods ?? [],
        actions: accessOpts.data?.actions ?? [],
        resourceTypes: accessOpts.data?.resourceTypes ?? [],
        bizTypes: accessOpts.data?.bizTypes ?? [],
        operatorNames: accessOpts.data?.operatorNames ?? [],
        ipLocations: accessOpts.data?.ipLocations ?? [],
        browserTypes: accessOpts.data?.browserTypes ?? []
      };
      successOptions.value = successOpts.data?.successOptions ?? [];
    } catch (error) {
      message(getErrorMessage(error, "加载筛选选项失败"), { type: "error" });
    } finally {
      optionsLoading.value = false;
    }
  }

  const clearFilters = () => {
    // 收起时高级字段已卸载，必须同步清除其查询值。
    for (const key of Object.keys(form)) {
      if (!["current", "size", "requestTime"].includes(key)) form[key] = "";
    }
    form.requestTime = [];
    form.effectiveOnly = false;
    form.current = 1;
  };

  const resetForm = formEl => {
    formEl?.resetFields();
    clearFilters();
    onSearch();
  };

  const showLocations = (data: LocationQuality, status: string) => {
    clearFilters();
    Object.assign(form, locationScope(data, status));
    onSearch();
  };

  /** 后端返回的筛选选项是 string[]，转成 SearchField 需要的 { label, value } */
  function toOptions(list: string[]) {
    return (list ?? []).map(v => ({ label: v, value: v }));
  }

  // 搜索区常显 3 项，其余可展开。
  const searchFields = computed<SearchField[]>(() => {
    const opts = filterOptions.value;
    return [
      {
        prop: "module",
        label: "所属模块",
        type: "select",
        filterable: true,
        placeholder: "请选择所属模块",
        options: toOptions(opts.modules)
      },
      { prop: "traceId", label: "TraceId", type: "input" },
      {
        prop: "uri",
        label: "请求接口",
        type: "input",
        placeholder: "请输入请求接口"
      },
      {
        prop: "ip",
        label: "来源 IP",
        type: "input",
        placeholder: "精确匹配 IPv4 或 IPv6"
      },
      {
        prop: "locationStatus",
        label: "定位状态",
        type: "select",
        options: [...locationOptions]
      },
      {
        prop: "method",
        label: "请求方法",
        type: "select",
        width: "sm",
        placeholder: "请选择请求方法",
        options: toOptions(opts.methods)
      },
      {
        prop: "action",
        label: "操作类型",
        type: "select",
        filterable: true,
        placeholder: "请选择操作类型",
        options: toOptions(opts.actions)
      },
      {
        prop: "resourceType",
        label: "资源类型",
        type: "select",
        filterable: true,
        placeholder: "请选择资源类型",
        options: toOptions(opts.resourceTypes)
      },
      { prop: "resourceId", label: "资源ID", type: "input" },
      {
        prop: "bizType",
        label: "业务类型",
        type: "select",
        filterable: true,
        placeholder: "请选择业务类型",
        options: toOptions(opts.bizTypes)
      },
      { prop: "bizId", label: "业务ID", type: "input" },
      { prop: "operatorId", label: "操作人ID", type: "input" },
      {
        prop: "operatorName",
        label: "操作人",
        type: "select",
        filterable: true,
        allowCreate: true,
        placeholder: "请选择或输入操作人",
        options: toOptions(opts.operatorNames)
      },
      {
        prop: "browserType",
        label: "浏览器类型",
        type: "select",
        placeholder: "请选择浏览器",
        options: toOptions(opts.browserTypes)
      },
      {
        prop: "ipLocation",
        label: "IP 归属地",
        type: "select",
        filterable: true,
        placeholder: "请选择归属地",
        options: toOptions(opts.ipLocations)
      },
      {
        prop: "description",
        label: "请求描述",
        type: "input",
        placeholder: "请输入请求描述"
      },
      {
        prop: "success",
        label: "状态",
        type: "select",
        width: "sm",
        placeholder: "请选择状态",
        options: successOptions.value,
        optionsLoading: optionsLoading.value
      },
      {
        prop: "requestTime",
        label: "请求时间",
        type: "datetimerange",
        valueFormat: "YYYY-MM-DD HH:mm:ss",
        shortcuts: true
      }
    ];
  });

  onMounted(() => {
    onSearch();
    loadFilterOptions();
  });

  return {
    form,
    loading,
    loadError,
    optionsLoading,
    successOptions,
    columns,
    dataList,
    pagination,
    filterOptions,
    searchFields,
    onSearch,
    onDetail,
    resetForm,
    showLocations,
    handleSizeChange,
    handleCellDblclick,
    handleCurrentChange
  };
}
