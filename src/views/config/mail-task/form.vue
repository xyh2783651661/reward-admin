<script setup lang="ts">
import { useMailSendTaskForm } from "./utils/formHook";
import type { MailSendTaskFormInline } from "./utils/types";
import MailRichEditor from "./components/MailRichEditor.vue";
import ReFriendPicker from "@/components/ReFriendPicker/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import { ref } from "vue";

defineOptions({
  name: "MailSendTaskForm"
});

const props = withDefaults(
  defineProps<{
    formInline: MailSendTaskFormInline;
    isEdit: boolean;
    onSaved?: () => void;
    onSuccess?: () => void;
    onClose?: () => void;
  }>(),
  {
    onSuccess: () => {},
    onClose: () => {}
  }
);

const {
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
} = useMailSendTaskForm(props);

function beforeUpload(file: File) {
  handleUpload(file);
  return false; // 阻止 el-upload 默认上传，走自定义
}

const previewVisible = ref(false);
const previewDocument = ref("");

/**
 * 富文本空态判断：wangeditor 未输入时 getHtml() 返回 `<p><br></p>`，
 * 这是 truthy 的，直接 `form.content || 兜底` 永远不生效，预览会渲染成一片空白。
 */
function isEmptyHtml(html: string) {
  if (/<img\b/i.test(html)) return false;
  return !(html || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function formatFileSize(size?: number) {
  return size ? `${(size / 1024).toFixed(1)}KB` : "-";
}

function buildPreviewDocument() {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" />
  <title>邮件预览</title>
  <style>
    body { max-width: 680px; margin: 20px auto; padding: 0 16px; font-family: Arial, "Microsoft YaHei", sans-serif; line-height: 1.7; color: #333; }
    img { max-width: 100%; height: auto; }
    .preview-empty { color: #999; }
  </style>
</head>
<body>
  ${isEmptyHtml(form.content) ? '<div class="preview-empty">暂无正文内容</div>' : form.content}
</body>
</html>`;
}

function preview() {
  previewDocument.value = buildPreviewDocument();
  previewVisible.value = true;
}
</script>

<template>
  <div class="mail-task-form">
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="100px"
      class="mail-task-form__body"
    >
      <section class="mail-task-form-section">
        <div class="mail-task-section-title">
          <span>基本信息</span>
          <small>任务名称可选，邮件主题与收件人为必填</small>
        </div>

        <el-row :gutter="16">
          <el-col :xs="24" :md="12">
            <el-form-item label="任务名称：" prop="taskName">
              <el-input
                v-model="form.taskName"
                placeholder="请输入任务名称（可选）"
                clearable
                maxlength="100"
                show-word-limit
              />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="邮件主题：" prop="subject">
              <el-input
                v-model="form.subject"
                placeholder="请输入邮件主题"
                clearable
                maxlength="200"
                show-word-limit
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="收件人：" required>
          <div class="recipient-field">
            <div class="recipient-field__tags">
              <el-tag
                v-for="r in selectedRecipients"
                :key="r.id"
                closable
                effect="plain"
                @close="
                  onRecipientsChange(
                    form.recipientIds.filter(id => id !== r.id)
                  )
                "
              >
                {{ r.name || "-" }} &lt;{{ r.email || "邮箱未设置" }}&gt;
              </el-tag>
              <span
                v-if="!selectedRecipients.length"
                class="recipient-field__placeholder"
              >
                尚未选择收件人
              </span>
            </div>
            <span class="recipient-field__ops">
              <el-button
                link
                type="primary"
                :icon="useRenderIcon('ri:user-add-line')"
                @click="openSelector"
              >
                选择业务好友
              </el-button>
              <el-button
                v-if="selectedCount"
                link
                type="danger"
                :icon="useRenderIcon('ri:delete-bin-line')"
                @click="onRecipientsChange([])"
              >
                清空
              </el-button>
            </span>
          </div>
          <div
            v-if="selectedCount > selectedRecipients.length"
            class="recipient-field__meta"
          >
            共选择 {{ selectedCount }} 人，当前仅显示前
            {{ selectedRecipients.length }} 个标签
          </div>
        </el-form-item>
      </section>

      <section class="mail-task-form-section">
        <div class="mail-task-section-title">
          <span>邮件内容</span>
          <small>支持变量、图片与链接，发送前建议先预览</small>
        </div>

        <el-form-item label="邮件正文：" prop="content">
          <MailRichEditor v-model="form.content" height="calc(100vh - 620px)" />
        </el-form-item>
      </section>

      <section class="mail-task-form-section">
        <div class="mail-task-section-title">
          <span>附件与备注</span>
          <small>附件随邮件一并发送</small>
        </div>

        <el-form-item label="附件：">
          <div class="w-full">
            <el-upload
              :show-file-list="false"
              :auto-upload="true"
              :before-upload="beforeUpload"
              accept="*"
            >
              <el-button :icon="useRenderIcon('ri:attachment-2')">
                上传附件
              </el-button>
            </el-upload>
            <div
              v-if="form.attachments.length"
              class="mail-task-form__attachments mt-3"
            >
              <el-tag
                v-for="(a, i) in form.attachments"
                :key="i"
                closable
                effect="plain"
                @close="removeAttachment(i)"
              >
                {{ a.fileName }}（{{
                  a.fileSize ? (a.fileSize / 1024).toFixed(1) + "KB" : "-"
                }}）
              </el-tag>
            </div>
          </div>
        </el-form-item>

        <el-form-item label="备注：">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            placeholder="备注（可选）"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
      </section>

      <div class="mail-task-form__actions">
        <el-button @click="cancel">取消</el-button>
        <el-button :icon="useRenderIcon('ri:eye-line')" @click="preview">
          预览
        </el-button>
        <el-button :disabled="sending" :loading="saving" @click="save(true)"
          >保存草稿</el-button
        >
        <el-button
          v-perms="'config:mailTask:send'"
          type="primary"
          :disabled="saving"
          :loading="sending"
          @click="send"
        >
          保存并确认发送
        </el-button>
      </div>
    </el-form>

    <el-dialog
      v-model="previewVisible"
      title="邮件预览"
      width="min(720px, calc(100% - 24px))"
      append-to-body
      destroy-on-close
    >
      <dl class="mail-draft-preview-meta">
        <dt>主题</dt>
        <dd>{{ form.subject || "未填写" }}</dd>
        <dt>收件人</dt>
        <dd>{{ selectedCount }} 人</dd>
        <dt>附件</dt>
        <dd>
          {{
            form.attachments
              .map(a => `${a.fileName}（${formatFileSize(a.fileSize)}）`)
              .join("、") || "无"
          }}
        </dd>
      </dl>
      <iframe
        class="mail-draft-preview-frame"
        title="邮件正文预览"
        :srcdoc="previewDocument"
        sandbox=""
        referrerpolicy="no-referrer"
      />
    </el-dialog>

    <ReFriendPicker
      v-model:visible="selectorVisible"
      :model-value="form.recipientIds"
      @update:model-value="onRecipientsChange"
    />
  </div>
</template>

<style lang="scss" scoped>
.mail-draft-preview-meta {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 6px 14px;
  margin: 0 0 14px;

  dt {
    color: var(--el-text-color-secondary);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
}

.mail-draft-preview-frame {
  display: block;
  width: 100%;
  height: min(55vh, 500px);
  background: #fff;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--ra-radius-md);
}

.mail-task-form {
  .mail-task-form__body {
    max-width: 1040px;
    padding: 4px 0 8px;
    margin: 0 auto;
  }

  .mail-task-form-section {
    padding: 16px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--ra-radius-lg);

    & + .mail-task-form-section {
      margin-top: 14px;
    }
  }

  .mail-task-section-title {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 14px;

    span {
      font-size: var(--ra-font-md);
      font-weight: 600;
      color: var(--el-text-color-primary);
    }

    small {
      font-size: var(--ra-font-xs);
      color: var(--el-text-color-secondary);
    }
  }

  .recipient-field {
    box-sizing: border-box;
    display: flex;
    gap: 8px;

    /* 操作区固定右上角：标签再多也只让左侧标签区换行，按钮不跟着往下跑 */
    align-items: flex-start;
    width: 100%;
    min-height: 32px;
    padding: 3px 8px;
    border: 1px solid var(--el-border-color);
    border-radius: var(--el-border-radius-base);
    transition: border-color var(--el-transition-duration);

    &:hover {
      border-color: var(--el-border-color-hover);
    }
  }

  /* 标签区：占满剩余宽度，内部自行换行，min-width:0 防长标签撑破父容器 */
  .recipient-field__tags {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    min-width: 0;

    /* 与右侧 32px 高的 link 按钮垂直居中（单行状态） */
    min-height: 32px;
  }

  .recipient-field__placeholder {
    font-size: var(--ra-font-sm);
    color: var(--el-text-color-placeholder);
  }

  .recipient-field__ops {
    display: flex;
    flex-shrink: 0;
    gap: 4px;
    align-items: center;
  }

  .recipient-field__meta {
    margin-top: 6px;
    font-size: var(--ra-font-xs);
    color: var(--el-text-color-secondary);
  }

  .mail-task-form__attachments {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .mail-task-form__actions {
    display: flex;
    gap: 12px;
    justify-content: flex-end;
    padding: 4px 0 8px;
  }
}
</style>
