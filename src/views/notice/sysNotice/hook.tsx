import { RA_DIALOG_WIDTH } from "@/constants";
import dayjs from "dayjs";
import { sources, sourceName } from "./utils/business";
import { alertMeta } from "./utils/records";
import { useUserStoreHook } from "@/store/modules/user";
import NoticePreview from "./NoticePreview.vue";
import {
  editor,
  payload,
  targets,
  noticeIssue,
  stages,
  stageLabel
} from "./utils/model";
import editForm from "./form.vue";
import { message } from "@/utils/message";
import { getErrorMessage, resultData } from "@/utils/error";
import { addDialog } from "@/components/ReDialog";
import type { FormItemProps } from "./utils/types";
import { deviceDetection } from "@pureadmin/utils";
import { ElMessageBox } from "element-plus";
import {
  noticeOverview,
  alertSummary,
  getSysNoticePage,
  deleteSysNotice,
  addSysNotice,
  updateSysNotice,
  publishSysNotice,
  withdrawSysNotice,
  getSysNoticeOptions
} from "@/api/notice";
import { useCrudTable } from "@/views/config/composables";
import type { SearchField } from "@/components/ReSearchBar/types";
import { type Ref, ref, h, computed, onMounted } from "vue";

type TagType = "primary" | "success" | "warning" | "info" | "danger" | "";

const noticeTypeMap: Record<number, { label: string; type: TagType }> = {
  1: { label: "功能更新", type: "success" },
  2: { label: "系统通知", type: "warning" },
  3: { label: "活动公告", type: "primary" }
};

const priorityMap: Record<
  number,
  { label: string; type: TagType; weight: string }
> = {
  4: { label: "信息", type: "info", weight: "低" },
  5: { label: "普通", type: "primary", weight: "标准" },
  7: { label: "警告", type: "warning", weight: "高" },
  9: { label: "紧急", type: "danger", weight: "最高" }
};

function toNumber(value: unknown, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function formatDateTime(value?: string) {
  return value ? dayjs(value).format("YYYY-MM-DD HH:mm:ss") : "-";
}

function getOnlineState(row: FormItemProps) {
  const meta = stages.find(item => item.key === row.stage);
  return {
    label: stageLabel(row.stage),
    type: meta?.tone ?? "info",
    hint: "v" + (row.version ?? 1)
  };
}

function getTimeRange(row: FormItemProps) {
  const publishTime = row.publishTime
    ? formatDateTime(row.publishTime)
    : "立即/未设置";
  const offlineTime = row.offlineTime
    ? formatDateTime(row.offlineTime)
    : "长期有效";

  return `${publishTime} 至 ${offlineTime}`;
}

export function useSysNotice(_tableRef?: Ref) {
  const formRef = ref();
  const overview = ref<Record<string, number>>({});
  const loadError = ref("");
  const overviewFailed = ref(false);
  const admin = computed(() => useUserStoreHook().roles.includes("admin"));
  const counts = ref<Record<string, number>>({});
  const summaryError = ref(false);
  async function refreshAlerts(id: number) {
    if (!admin.value) return;
    try {
      const value = resultData(await alertSummary());
      if (id === seq) {
        counts.value = value;
        summaryError.value = false;
      }
    } catch {
      if (id === seq) {
        counts.value = {};
        summaryError.value = true;
      }
    }
  }
  let seq = 0;
  async function refreshOverview(id: number) {
    try {
      const data = resultData(await noticeOverview());
      if (id === seq) {
        overview.value = data;
        overviewFailed.value = false;
      }
    } catch {
      if (id === seq) {
        overview.value = {};
        overviewFailed.value = true;
      }
    }
  }

  const {
    form,
    loading,
    dataList,
    pagination,
    onSearch,
    resetForm,
    handleDelete,
    handleSizeChange,
    handleCurrentChange,
    handleSelectionChange
  } = useCrudTable({
    searchApi: async params => {
      const id = ++seq;
      loadError.value = "";
      void refreshOverview(id);
      void refreshAlerts(id);
      try {
        const response = await getSysNoticePage({ ...params });
        resultData(response);
        return response;
      } catch (e) {
        if (id === seq) loadError.value = getErrorMessage(e, "加载公告失败");
        throw e;
      }
    },
    deleteApi: (id, row) => deleteSysNotice(id, row?.version),
    deleteMessage: row => `已删除公告「${row.title ?? row.id}」`,
    defaultForm: {
      keyword: "",
      filterNoticeType: "",
      source: "",
      priority: "",
      platformMask: "",
      stage: "all",
      alertState: "",
      current: 1,
      size: 10
    }
  });

  const noticeTypeOptions = ref<Array<{ value: any; label: string }>>([]);
  const priorityOptions = ref<Array<{ value: any; label: string }>>([]);
  const platformOptions = ref<Array<{ value: any; label: string }>>([]);
  async function loadSysNoticeOptions() {
    try {
      const { data } = await getSysNoticeOptions();
      noticeTypeOptions.value = data?.noticeTypeOptions ?? [];
      priorityOptions.value = data?.priorityOptions ?? [];
      platformOptions.value = data?.platformOptions ?? [];
    } catch (e) {
      message(getErrorMessage(e, "加载公告选项失败"), { type: "error" });
    }
  }

  onMounted(() => {
    loadSysNoticeOptions();
  });

  const searchFields = computed<SearchField[]>(() => [
    {
      prop: "keyword",
      label: "关键词",
      type: "input",
      width: "lg",
      placeholder: "搜索标题或内容"
    },
    {
      prop: "source",
      label: "来源",
      type: "select",
      width: "sm",
      options: sources
    },
    {
      prop: "filterNoticeType",
      label: "类型",
      type: "select",
      width: "sm",
      options: noticeTypeOptions.value
    },
    {
      prop: "priority",
      label: "优先级",
      type: "select",
      width: "sm",
      options: priorityOptions.value
    },
    {
      prop: "platformMask",
      label: "平台",
      type: "select",
      width: "sm",
      options: platformOptions.value
    }
  ]);

  const columns: TableColumnList = [
    {
      label: "公告内容",
      prop: "title",
      minWidth: 280,
      cellRenderer: ({ row }) => {
        const typeMeta = noticeTypeMap[toNumber(row.noticeType)] ?? {
          label: row.noticeType || "未知类型",
          type: "info"
        };
        return (
          <div class="notice-title-cell">
            <div class="notice-title-line">
              <span class="notice-title-text">{row.title || "未命名公告"}</span>
              {row.source && (
                <el-tag size="small" effect="plain">
                  {sourceName(row.source)}
                  {Number(row.repeatCount) > 0
                    ? " · " + (Number(row.repeatCount) + 1) + " 次"
                    : ""}
                </el-tag>
              )}
              <el-tag size="small" type={typeMeta.type} effect="light" round>
                {typeMeta.label}
              </el-tag>
            </div>
            {row.alert && (
              <div class="progress-line">
                <el-tag size="small" type={alertMeta(row.alert.state)?.tone}>
                  {alertMeta(row.alert.state)?.label}
                </el-tag>
                <span>{row.alert.operator || "等待跟进"}</span>
              </div>
            )}
            <div class="notice-content-preview">
              {row.content || "暂无公告内容"}
            </div>
          </div>
        );
      }
    },
    {
      label: "优先级",
      prop: "priority",
      minWidth: 110,
      cellRenderer: ({ row, props }) => {
        const meta = priorityMap[toNumber(row.priority)] ?? {
          label: row.priority || "-",
          type: "info",
          weight: "未知"
        };
        return (
          <div class="notice-priority-cell">
            <el-tag size={props.size} type={meta.type} effect="dark" round>
              {meta.label}
            </el-tag>
            <span>{meta.weight}</span>
          </div>
        );
      }
    },
    {
      label: "目标平台",
      prop: "platformMask",
      minWidth: 160,
      cellRenderer: ({ row }) => {
        const platforms = targets(row.platformMask || 15);
        return platforms.length ? (
          <div class="notice-platform-cell">
            {platforms.map(item => (
              <el-tag key={item.value} type={item.type} effect="plain" round>
                {item.label}
              </el-tag>
            ))}
          </div>
        ) : (
          <span class="notice-empty-text">未设置</span>
        );
      }
    },
    {
      label: "状态",
      prop: "status",
      minWidth: 120,
      cellRenderer: ({ row, props }) => {
        const meta = getOnlineState(row);
        return (
          <div class="notice-status-cell">
            <el-tag size={props.size} type={meta.type} effect="light" round>
              {meta.label}
            </el-tag>
            <span>{meta.hint}</span>
          </div>
        );
      }
    },
    {
      label: "展示周期",
      prop: "publishTime",
      minWidth: 240,
      cellRenderer: ({ row }) => (
        <div class="notice-time-cell">
          <span>{getTimeRange(row)}</span>
          {row.minVersion ? (
            <em>最低版本 {row.minVersion}</em>
          ) : (
            <em>全版本可见</em>
          )}
        </div>
      )
    },
    {
      label: "阅读情况",
      prop: "currentReaders",
      minWidth: 134,
      cellRenderer: ({ row }) => (
        <div
          class="notice-status-cell"
          title={"本版最近已读 " + formatDateTime(row.lastReadTime)}
        >
          <strong>本版已读 {row.currentReaders ?? 0}</strong>
          <span>仅旧版已读 {row.earlierReaders ?? 0}</span>
        </div>
      )
    },
    {
      label: "操作",
      fixed: "right",
      width: 270,
      slot: "operation"
    }
  ];

  function openDialog(title = "新增", row?: FormItemProps) {
    addDialog({
      title: `${title}公告`,
      props: { formInline: editor(row, title === "复制") },
      width: RA_DIALOG_WIDTH.md,
      draggable: true,
      sureBtnLoading: true,
      fullscreen: deviceDetection() || window.innerWidth <= 760,
      fullscreenIcon: true,
      closeOnClickModal: false,
      contentRenderer: () => h(editForm, { ref: formRef, formInline: null }),
      beforeSure: async (done, { options, closeLoading }) => {
        const FormRef = formRef.value.getRef();
        const curData = options.props.formInline as FormItemProps;

        try {
          const valid = await FormRef.validate().catch(() => false);
          if (!valid) {
            closeLoading();
            return;
          }
          const issue = noticeIssue(curData);
          if (issue) {
            message(issue, { type: "warning" });
            closeLoading();
            return;
          }
          const editing = title === "修改";
          if (editing && Number(curData.status) === 1) {
            const ok = await ElMessageBox.confirm(
              "保存会直接更新已发布的公告。展示期内，读过旧版的收件人也会再次看到未读提醒。",
              "确认更新已发布公告",
              {
                confirmButtonText: "确认更新",
                cancelButtonText: "继续编辑",
                type: "warning"
              }
            ).then(
              () => true,
              () => false
            );
            if (!ok) {
              closeLoading();
              return;
            }
          }
          const api = editing ? updateSysNotice : addSysNotice;
          resultData(await api(payload(curData)));
          message(editing ? "公告已更新" : "已保存为草稿，尚未发布", {
            type: "success"
          });
          done();
          onSearch();
        } catch (error) {
          closeLoading();
          message(getErrorMessage(error, `${title}公告失败`), {
            type: "error"
          });
        }
      }
    });
  }

  async function handlePublish(row: FormItemProps) {
    if (!row.id) {
      message("缺少公告 ID，无法发布", { type: "warning" });
      return;
    }

    try {
      await ElMessageBox.confirm(h(NoticePreview, { row }), "发布前确认", {
        confirmButtonText: "确认发布",
        cancelButtonText: "取消"
      });
      const data = resultData(await publishSysNotice(row.id, row.version));
      message(
        data?.stage === "scheduled"
          ? "公告已排期，将按设定时间展示"
          : "公告已发布",
        { type: "success" }
      );
      onSearch();
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        message(getErrorMessage(error, "发布失败"), { type: "error" });
      }
    }
  }

  async function handleWithdraw(row: FormItemProps) {
    if (!row.id) {
      message("缺少公告 ID，无法撤回", { type: "warning" });
      return;
    }

    try {
      await ElMessageBox.confirm(
        `撤回后「${row.title}」将停止对用户展示，是否继续？`,
        "撤回公告",
        {
          confirmButtonText: "确认撤回",
          cancelButtonText: "取消",
          type: "warning"
        }
      );
      resultData(await withdrawSysNotice(row.id, row.version));
      message("公告已撤回", { type: "success" });
      onSearch();
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        message(getErrorMessage(error, "撤回失败"), { type: "error" });
      }
    }
  }

  return {
    overview,
    overviewFailed,
    counts,
    admin,
    summaryError,
    loadError,
    form,
    loading,
    columns,
    dataList,
    pagination,
    searchFields,
    onSearch,
    resetForm: (el: any) => {
      form.stage = "all";
      form.alertState = "";
      resetForm(el);
    },
    openDialog,
    handleDelete,
    handlePublish,
    handleWithdraw,
    handleSizeChange,
    handleCurrentChange,
    handleSelectionChange
  };
}
