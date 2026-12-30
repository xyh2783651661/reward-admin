import { resultData } from "@/utils/error";
import { dayWindow } from "@/utils/dayWindow";
import { getErrorMessage } from "@/utils/error";
import dayjs from "dayjs";
import { message } from "@/utils/message";
import { useDownload } from "@/hooks/useDownload";
import { getMailSendRecordsList, exportMailSendRecords } from "@/api/system";
import { getMailSendRecordOptions, getMailSendRecordDetail } from "@/api/mail";
import type { OptionsResponse } from "@/components/ReSelect/types";
import { usePublicHooks } from "@/hooks/usePublicHooks";
import type { PaginationProps } from "@pureadmin/table";
import { reactive, ref, onMounted, toRaw, computed } from "vue";
import { useRecordLink } from "@/hooks/useRecordLink";
import { useRoute } from "vue-router";
import type { SearchField } from "@/components/ReSearchBar/types";
import { addDialog } from "@/components/ReDialog/index";
import Detail from "@/views/monitor/logs/login/detail.vue";
import type { MailSendRecordItem } from "./types";

export function useMailLog() {
  // 支持从数据分析中心下钻：读取 URL query 预填筛选条件
  const route = useRoute();
  const form = reactive({
    subject: "",
    status: (typeof route.query.status === "string" && route.query.status !== ""
      ? Number(route.query.status)
      : "") as number | "",
    type: typeof route.query.type === "string" ? route.query.type : "",
    mqStatus: "" as number | "",
    recipient: "",
    messageId: "",
    priority: "" as number | "",
    provider: "",
    createdTimeRange: dayWindow(route.query),
    requestTime: [] as string[],
    current: 1,
    size: 10
  });
  const dataList = ref<MailSendRecordItem[]>([]);
  const loading = ref(true);
  const optionsLoading = ref(false);
  // 统一承接 options 接口返回，避免每页手写多个 xxxOptions ref
  const options = reactive<OptionsResponse>({
    statusOptions: [],
    typeOptions: [],
    mqStatusOptions: [],
    priorityOptions: [],
    providerOptions: []
  });
  const { tagStyle } = usePublicHooks();
  const { loading: exportLoading, runExport } = useDownload();

  const priorityLabel: Record<number, string> = {
    1: "高",
    2: "较高",
    3: "中",
    4: "较低",
    5: "低"
  };
  const priorityTagType: Record<number, string> = {
    1: "danger",
    2: "warning",
    3: "info",
    4: "info",
    5: "info"
  };
  const mqStatusLabel: Record<number, string> = {
    0: "待投递",
    1: "投递中",
    2: "已投递",
    3: "投递失败"
  };
  const mqStatusTagType: Record<number, string> = {
    0: "info",
    1: "warning",
    2: "success",
    3: "danger"
  };

  const mailStatusLabel: Record<number, string> = {
    0: "待发送",
    1: "成功",
    2: "失败",
    3: "发送中",
    4: "重试中",
    5: "已取消",
    6: "状态未知"
  };

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: 10,
    currentPage: 1,
    background: true
  });
  const columns: TableColumnList = [
    {
      label: "ID",
      prop: "id"
    },
    {
      label: "主题",
      prop: "subject"
    },
    {
      label: "接收人",
      prop: "recipient",
      minWidth: 100
    },
    {
      label: "邮件类型",
      prop: "type",
      minWidth: 140,
      formatter: ({ type }) => type || "-"
    },
    {
      label: "状态",
      prop: "status",
      minWidth: 100,
      cellRenderer: ({ row, props }) => (
        <el-tag size={props.size} style={tagStyle.value(row.status)}>
          {mailStatusLabel[row.status as number] ?? "未知"}
        </el-tag>
      )
    },
    {
      label: "创建时间",
      prop: "createdTime",
      minWidth: 170,
      cellRenderer: ({ row }) =>
        row.createdTime
          ? dayjs(row.createdTime).format("YYYY-MM-DD HH:mm:ss")
          : "-"
    },
    {
      label: "发送时间",
      prop: "lastSendTime",
      minWidth: 170,
      cellRenderer: ({ row }) =>
        row.status == 1 && row.lastSendTime
          ? dayjs(row.lastSendTime).format("YYYY-MM-DD HH:mm:ss")
          : ""
    },
    {
      label: "发送次数",
      prop: "sendAttempts"
    },
    {
      label: "优先级",
      prop: "priority",
      minWidth: 90,
      cellRenderer: ({ row }) => {
        const p = row.priority as number;
        if (p == null) return <span>-</span>;
        return (
          <el-tag
            size="small"
            type={priorityTagType[p] ?? "info"}
            effect="plain"
          >
            {priorityLabel[p] ?? p}
          </el-tag>
        );
      }
    },
    {
      label: "MQ状态",
      prop: "mqStatus",
      minWidth: 100,
      cellRenderer: ({ row }) => {
        const s = row.mqStatus as number;
        if (s == null) return <span>-</span>;
        return (
          <el-tag
            size="small"
            type={mqStatusTagType[s] ?? "info"}
            effect="plain"
          >
            {mqStatusLabel[s] ?? s}
          </el-tag>
        );
      }
    },
    {
      label: "供应商",
      prop: "provider",
      minWidth: 120,
      formatter: ({ provider }) => provider || "-"
    },
    {
      label: "操作",
      fixed: "right",
      slot: "operation"
    }
  ];

  useRecordLink(
    "mailRecordId",
    (id, current) => void onDetail({ id }, current)
  );
  async function onDetail(row: { id?: string | number }, current = () => true) {
    if (row.id == null) return;

    try {
      const { data } = await getMailSendRecordDetail<MailSendRecordItem>(
        row.id
      );
      if (!current()) return;
      if (!data) {
        message("未找到该邮件记录", {
          type: "warning"
        });
        return;
      }

      addDialog({
        title: `邮件详情${data.subject ? ` - ${data.subject}` : ""}`,
        fullscreen: true,
        hideFooter: true,
        contentRenderer: () => Detail,
        props: {
          record: data
        }
      });
    } catch (e) {
      if (!current()) return;
      console.error("加载邮件详情失败", e);
      message("加载邮件详情失败", {
        type: "error"
      });
    }
  }

  /**
   * 导出当前筛选条件下的邮件发送记录。
   *
   * 去掉分页参数：后端按「筛选条件 + 行数上限」导出，
   * 带上 current/size 反而只会导出当前这一页。
   */
  function exportExcel() {
    const payload = { ...toRaw(form) };
    delete payload.current;
    delete payload.size;
    return runExport(
      () => exportMailSendRecords(payload),
      () => `邮件发送记录_${dayjs().format("YYYY-MM-DD_HH-mm-ss")}.xlsx`
    );
  }

  function handleSizeChange(val: number) {
    form.size = val;
    form.current = 1; // 切换 pageSize 时重置到第一页
    onSearch();
  }

  function handleCurrentChange(val: number) {
    form.current = val;
    onSearch();
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  const loadError = ref("");
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    try {
      const data = resultData(
        await getMailSendRecordsList<MailSendRecordItem>({ ...toRaw(form) })
      );
      if (searchId === latestSearchId) loadError.value = "";
      if (searchId !== latestSearchId) return;
      dataList.value = data?.records ?? [];
      pagination.total = data?.total ?? 0;
      pagination.pageSize = data?.size ?? pagination.pageSize;
      pagination.currentPage = data?.current ?? pagination.currentPage;
    } catch (e) {
      if (searchId !== latestSearchId) return;
      loadError.value = getErrorMessage(e, "读取邮件记录失败");
      dataList.value = [];
      pagination.total = 0;
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  const resetForm = formEl => {
    if (!formEl) return;
    formEl.resetFields();
    Object.assign(form, {
      createdTimeRange: [],
      requestTime: [],
      status: "",
      type: "",
      subject: "",
      mqStatus: "",
      recipient: "",
      messageId: ""
    });
    form.current = 1;
    onSearch();
  };

  // 搜索区字段配置：9 项，常显 3 项 + 展开/收起
  const searchFields = computed<SearchField[]>(() => [
    { prop: "subject", label: "主题", type: "input" },
    {
      prop: "status",
      label: "状态",
      type: "select",
      width: "sm",
      placeholder: "请选择",
      options: options.statusOptions,
      optionsLoading: optionsLoading.value
    },
    {
      prop: "type",
      label: "邮件类型",
      type: "select",
      filterable: true,
      options: options.typeOptions,
      optionsLoading: optionsLoading.value
    },
    {
      prop: "mqStatus",
      label: "MQ状态",
      type: "select",
      width: "sm",
      options: options.mqStatusOptions,
      optionsLoading: optionsLoading.value
    },
    {
      prop: "recipient",
      label: "收件人",
      type: "input",
      placeholder: "请输入收件人邮箱"
    },
    { prop: "messageId", label: "消息ID", type: "input" },
    {
      prop: "priority",
      label: "优先级",
      type: "select",
      width: "sm",
      options: options.priorityOptions,
      optionsLoading: optionsLoading.value
    },
    {
      prop: "provider",
      label: "供应商",
      type: "select",
      filterable: true,
      width: "sm",
      placeholder: "请选择",
      options: options.providerOptions,
      optionsLoading: optionsLoading.value
    },
    {
      prop: "createdTimeRange",
      label: "创建时间",
      type: "datetimerange",
      valueFormat: "YYYY-MM-DD HH:mm:ss",
      shortcuts: true
    },
    {
      prop: "requestTime",
      label: "发送时间",
      type: "datetimerange",
      valueFormat: "YYYY-MM-DD HH:mm:ss",
      shortcuts: true
    }
  ]);

  async function loadStatusOptions() {
    optionsLoading.value = true;
    try {
      const { data } = await getMailSendRecordOptions();
      if (data) {
        Object.assign(options, data);
      }
    } catch (e) {
      message(getErrorMessage(e, "加载邮件状态选项失败"), { type: "error" });
    } finally {
      optionsLoading.value = false;
    }
  }

  onMounted(() => {
    onSearch();
    loadStatusOptions();
  });

  return {
    form,
    loading,
    loadError,
    optionsLoading,
    options,
    columns,
    dataList,
    pagination,
    searchFields,
    onSearch,
    resetForm,
    exportExcel,
    exportLoading,
    handleSizeChange,
    handleCurrentChange,
    onDetail
  };
}
