import { ref, reactive, computed } from "vue";
import { message } from "@/utils/message";
import { confirmAndSend } from "./send";
import { resultData, getErrorMessage } from "@/utils/error";
import {
  addMailSendTask,
  updateMailSendTask,
  getMailRecipientList,
  uploadMailAttachment
} from "@/api/system";
import type { MailSendTaskAttachment, MailSendTaskFormInline } from "./types";

export interface RecipientOption {
  id: number;
  email: string;
  name: string;
  recipientId?: number;
  recipientName?: string;
  recipientEmail?: string;
}

export interface MailSendTaskFormProps {
  formInline: MailSendTaskFormInline;
  isEdit: boolean;
  onSaved?: () => void;
  onSuccess?: () => void;
  onClose?: () => void;
}

export function useMailSendTaskForm(props: MailSendTaskFormProps) {
  const isEdit = computed(() => props.isEdit);

  const formRef = ref();
  const saving = ref(false);
  const sending = ref(false);

  const form = reactive({
    id: props.formInline.id as number | undefined,
    taskName: props.formInline.taskName ?? "",
    subject: props.formInline.subject ?? "",
    content: props.formInline.content ?? "",
    remark: props.formInline.remark ?? "",
    recipientIds: [...(props.formInline.recipientIds ?? [])] as number[],
    attachments: [
      ...(props.formInline.attachments ?? [])
    ] as MailSendTaskAttachment[]
  });

  // 编辑态直接回显收件人姓名/邮箱快照（父组件已通过 detail 接口传入）
  const selectedRecipients = ref<RecipientOption[]>(
    (props.formInline.recipients ?? []).map(r => ({
      id: r.recipientId,
      name: r.recipientName,
      email: r.recipientEmail
    }))
  );
  const selectorVisible = ref(false);

  const rules = {
    subject: [{ required: true, message: "请输入邮件主题", trigger: "blur" }],
    content: [{ required: true, message: "请输入邮件正文", trigger: "blur" }]
  };

  const selectedCount = computed(() => form.recipientIds.length);

  function openSelector() {
    selectorVisible.value = true;
  }

  function onRecipientsChange(ids: number[]) {
    form.recipientIds = ids;
    loadRecipientLabels(ids);
  }

  /** 回显已选收件人姓名/邮箱标签 */
  async function loadRecipientLabels(ids: number[]) {
    if (!ids?.length) {
      selectedRecipients.value = [];
      return;
    }
    try {
      // 分批回显已选收件人（默认一页最多 100 条，超出仅显示数量）
      const { data } = await getMailRecipientList({ current: 1, size: 200 });
      const all = data.records as RecipientOption[];
      selectedRecipients.value = all.filter(r => ids.includes(r.id));
    } catch {
      selectedRecipients.value = [];
    }
  }

  /** 附件上传（复用后端统一文件存储） */
  async function handleUpload(file: File) {
    try {
      const res: any = await uploadMailAttachment(file);
      if (res.code === 200 && res.data) {
        form.attachments.push({
          fileName: res.data.fileName,
          filePath: res.data.filePath,
          fileSize: res.data.fileSize,
          contentType: res.data.contentType
        });
        message("附件上传成功", { type: "success" });
      } else {
        message(res.msg || "附件上传失败", { type: "error" });
      }
    } catch {
      message("附件上传失败", { type: "error" });
    }
  }

  function removeAttachment(index: number) {
    form.attachments.splice(index, 1);
  }

  async function save(draft = true) {
    if (saving.value || sending.value) return;
    if (!form.recipientIds.length) {
      message("请选择收件人", { type: "warning" });
      return;
    }
    const loading = draft ? saving : sending;
    loading.value = true;
    try {
      if (!(await formRef.value.validate().catch(() => false))) return;
      const data = resultData(
        await (form.id
          ? updateMailSendTask({ ...form })
          : addMailSendTask({ ...form }))
      );
      if (!data?.id) throw new Error("保存结果未确认，请刷新任务列表");
      form.id = data.id;
      if (draft) {
        message("草稿已保存", { type: "success" });
        props.onSuccess?.();
        return;
      }
      props.onSaved?.();
      if (await confirmAndSend(data.id)) props.onSuccess?.();
      else message("未发送，已保留草稿", { type: "info" });
    } catch (e) {
      message(getErrorMessage(e, "操作结果未确认，请刷新任务列表核对"), {
        type: "error"
      });
    } finally {
      loading.value = false;
    }
  }
  const send = () => save(false);

  function cancel() {
    props.onClose?.();
  }

  return {
    formRef,
    form,
    rules,
    saving,
    sending,
    isEdit,
    selectedRecipients,
    selectedCount,
    selectorVisible,
    openSelector,
    onRecipientsChange,
    handleUpload,
    removeAttachment,
    save,
    send,
    cancel
  };
}
