import type { DetailTagType } from "@/components/ReDetail";
import dayjs from "dayjs";
import { message } from "@/utils/message";
import { getErrorMessage, resultData } from "@/utils/error";
import { confirmAndSend } from "./send";
import { ElTag, ElMessageBox } from "element-plus";
import { ref, h, computed } from "vue";
import type { SearchField } from "@/components/ReSearchBar/types";
import { addDialog, closeDialog } from "@/components/ReDialog";
import editForm from "../form.vue";
import detailComp from "../detail.vue";
import type { MailSendTaskFormInline } from "./types";
import {
  getMailSendTaskList,
  getMailSendTaskDetail,
  deleteMailSendTask,
  cancelMailSendTask,
  getMailSendTaskOptions
} from "@/api/system";
import { useCrudTable } from "../../composables";

// 任务状态 -> 展示文案与 tag 类型（与后端 MailSendTaskStatus.code 对齐）
export const taskStatusMap: Record<number, { label: string; tag: string }> = {
  0: { label: "草稿", tag: "info" },
  1: { label: "发送中", tag: "warning" },
  2: { label: "发送成功", tag: "success" },
  3: { label: "部分成功", tag: "warning" },
  4: { label: "发送失败", tag: "danger" },
  5: { label: "已取消", tag: "info" },
  6: { label: "待核实", tag: "warning" }
};

export function useMailSendTask() {
  const statusOptions = ref<Array<{ value: number; label: string }>>([]);
  const sendLoadingMap = ref<Record<string, boolean>>({});

  const {
    form,
    loading,
    dataList,
    pagination,
    onSearch,
    resetForm,
    handleDelete,
    handleSizeChange,
    handleCurrentChange
  } = useCrudTable({
    searchApi: getMailSendTaskList,
    deleteApi: deleteMailSendTask,
    defaultForm: { taskNo: "", taskName: "", subject: "", status: "" },
    deleteMessage: row => `已删除任务「${row.taskName || row.taskNo}」`
  });

  const columns: TableColumnList = [
    { label: "任务编号", prop: "taskNo", minWidth: 150 },
    { label: "任务名称", prop: "taskName", minWidth: 130 },
    {
      label: "邮件主题",
      prop: "subject",
      minWidth: 200,
      showOverflowTooltip: true
    },
    { label: "发送人数", prop: "validCount", minWidth: 90, align: "center" },
    { label: "成功数", prop: "successCount", minWidth: 80, align: "center" },
    { label: "失败数", prop: "failedCount", minWidth: 80, align: "center" },
    {
      label: "状态",
      prop: "status",
      minWidth: 100,
      align: "center",
      cellRenderer: ({ row }) =>
        h(
          ElTag,
          {
            type: (taskStatusMap[row.status]?.tag ?? "info") as DetailTagType,
            size: "small"
          },
          () => taskStatusMap[row.status]?.label ?? row.status
        )
    },
    {
      label: "创建时间",
      prop: "createdTime",
      minWidth: 160,
      formatter: ({ createdTime }) =>
        createdTime ? dayjs(createdTime).format("YYYY-MM-DD HH:mm:ss") : "-"
    },
    { label: "操作", fixed: "right", width: 302, slot: "operation" }
  ];

  /** 新建/编辑：全屏弹层，内联按钮提交 */
  function openDialog(row?: any) {
    const isEdit = !!row?.id;

    const open = (formInline: MailSendTaskFormInline) => {
      addDialog({
        title: isEdit ? "编辑邮件发送任务" : "新建邮件发送任务",
        fullscreen: true,
        fullscreenIcon: true,
        closeOnClickModal: false,
        hideFooter: true,
        contentRenderer: ({ options, index }) =>
          h(editForm, {
            formInline,
            isEdit,
            onSaved: () => onSearch(),
            onSuccess: () => {
              closeDialog(options, index);
              onSearch();
            },
            onClose: () => closeDialog(options, index)
          })
      });
    };

    if (!isEdit) {
      open({
        taskName: "",
        subject: "",
        content: "",
        remark: "",
        recipientIds: [],
        attachments: []
      });
      return;
    }

    getMailSendTaskDetail(row.id)
      .then(({ data }) => {
        open({
          id: data.id,
          taskName: data.taskName ?? "",
          subject: data.subject ?? "",
          content: data.content ?? "",
          remark: data.remark ?? "",
          recipientIds: data.recipientIds ?? [],
          attachments: (data.attachments ?? []).map(a => ({
            fileName: a.fileName ?? "",
            filePath: a.filePath ?? "",
            fileSize: a.fileSize ?? 0,
            contentType: a.contentType ?? ""
          })),
          recipients: data.recipients ?? []
        });
      })
      .catch(e => {
        message(getErrorMessage(e, "加载任务数据失败"), { type: "error" });
      });
  }

  function openDetail(row: { id: string | number }) {
    addDialog({
      title: "邮件投递详情",
      fullscreen: true,
      fullscreenIcon: true,
      hideFooter: true,
      contentRenderer: () =>
        h(detailComp, { taskId: row.id, onChanged: () => onSearch() })
    });
  }

  /** 发送：先检查再确认 */
  async function cancelDraft(row: {
    id: number | string;
    status: number;
    taskName?: string;
    taskNo?: string;
  }) {
    if (row.status !== 0 || sendLoadingMap.value[row.id]) return;
    sendLoadingMap.value[row.id] = true;
    try {
      await ElMessageBox.confirm(
        `将保留「${row.taskName || row.taskNo}」的记录，取消后不能编辑或发送。仅限尚未发送的草稿。`,
        "取消邮件草稿？",
        {
          confirmButtonText: "确认取消草稿",
          cancelButtonText: "保留草稿",
          type: "warning"
        }
      );
      resultData(await cancelMailSendTask(row.id));
      message("草稿已取消", { type: "success" });
    } catch (e) {
      if (e === "cancel" || e === "close") return;
      message(getErrorMessage(e, "取消失败，请核对最新状态"), {
        type: "error"
      });
    } finally {
      sendLoadingMap.value[row.id] = false;
    }
    onSearch();
  }

  async function handleSend(row: any) {
    if (sendLoadingMap.value[row.id]) return;
    sendLoadingMap.value[row.id] = true;
    try {
      if (await confirmAndSend(row.id)) onSearch();
    } catch (e) {
      message(getErrorMessage(e, "发送结果未确认，请刷新任务状态"), {
        type: "error"
      });
    } finally {
      sendLoadingMap.value[row.id] = false;
    }
  }

  // 搜索区字段配置：4 项一行平铺
  const searchFields = computed<SearchField[]>(() => [
    { prop: "taskNo", label: "任务编号", type: "input" },
    { prop: "taskName", label: "任务名称", type: "input" },
    { prop: "subject", label: "邮件主题", type: "input" },
    {
      prop: "status",
      label: "状态",
      type: "select",
      width: "sm",
      options: statusOptions.value
    }
  ]);

  async function loadStatusOptions() {
    try {
      const { data } = await getMailSendTaskOptions();
      statusOptions.value = data?.statusOptions ?? [];
    } catch (e) {
      message(getErrorMessage(e, "加载状态选项失败"), { type: "error" });
    }
  }

  return {
    form,
    loading,
    dataList,
    columns,
    pagination,
    statusOptions,
    searchFields,
    sendLoadingMap,
    onSearch,
    resetForm,
    handleDelete,
    handleSizeChange,
    handleCurrentChange,
    openDialog,
    openDetail,
    handleSend,
    cancelDraft,
    loadStatusOptions
  };
}
