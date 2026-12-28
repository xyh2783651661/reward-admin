<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { getSysNoticeDetail, handleNoticeAlert } from "@/api/notice";
import { message } from "@/utils/message";
import { resultData, getErrorMessage } from "@/utils/error";
import { operations, handlingActions, alertMeta } from "./utils/records";
import type { AlertProgress } from "./utils/types";
const props = defineProps<{ id: string | number; progress: AlertProgress }>();
const emit = defineEmits<{
  changed: [id: string | number, progress?: AlertProgress | null];
}>();
const noteId = useId();
const actions = computed(() => handlingActions(props.progress.state));
const selected = ref("");
const note = ref("");
const saving = ref(false);
const error = ref("");
const required = computed(() => selected.value !== "ALERT_START");
function reset() {
  selected.value = "";
  note.value = "";
  error.value = "";
}
async function reload() {
  if (saving.value) return;
  saving.value = true;
  try {
    const data = resultData(await getSysNoticeDetail(props.id));
    reset();
    emit("changed", props.id, data.alert);
  } catch (e) {
    error.value = getErrorMessage(e, "刷新失败，请关闭详情后重新查询");
  } finally {
    saving.value = false;
  }
}
async function submit() {
  if (
    saving.value ||
    !actions.value.includes(selected.value) ||
    (required.value && !note.value.trim())
  )
    return;
  saving.value = true;
  error.value = "";
  try {
    const result = resultData(
      await handleNoticeAlert<AlertProgress>(props.id, {
        action: selected.value,
        revision: props.progress.revision,
        note: note.value.trim()
      })
    );
    reset();
    emit("changed", props.id, result);
    message("告警进度已更新", { type: "success" });
  } catch (e) {
    error.value = getErrorMessage(e, "更新失败，请重新加载进度后核对");
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <section class="handling" aria-label="告警处理">
    <header>
      <strong>告警跟进</strong>
      <el-tag :type="alertMeta(progress.state)?.tone" size="small">{{
        alertMeta(progress.state)?.label
      }}</el-tag>
      <el-button
        v-if="!selected"
        link
        type="primary"
        :disabled="saving"
        @click="reload"
        >刷新进度</el-button
      >
    </header>
    <p v-if="progress.operator">
      {{ progress.operator }} · {{ progress.time?.replace("T", " ") }}
    </p>
    <p v-if="progress.note" class="note">{{ progress.note }}</p>
    <p v-if="progress.state === 'PENDING'">
      更新进度不会标记已读，也不会重新推送公告。
    </p>
    <div v-if="!selected" class="buttons">
      <el-button
        v-for="(action, i) in actions"
        :key="action"
        :type="i === 0 ? 'primary' : 'default'"
        :disabled="saving"
        size="small"
        @click="selected = action"
        >{{ operations[action] }}</el-button
      >
    </div>
    <form v-else @submit.prevent="submit">
      <label :for="noteId"
        >{{ operations[selected] }} ·
        {{ required ? "请填写原因" : "备注选填" }}</label
      >
      <el-input
        :id="noteId"
        v-model="note"
        type="textarea"
        :rows="2"
        maxlength="300"
        show-word-limit
        :disabled="saving"
        placeholder="记录处理情况，请勿填写密码或个人信息"
      />
      <div class="buttons">
        <el-button
          native-type="submit"
          type="primary"
          size="small"
          :loading="saving"
          :disabled="required && !note.trim()"
          >确认{{ operations[selected] }}</el-button
        >
        <el-button size="small" :disabled="saving" @click="reset"
          >取消</el-button
        >
      </div>
    </form>
    <div v-if="error" class="error" role="alert">
      {{ error }}
      <el-button
        v-if="selected"
        link
        type="primary"
        :disabled="saving"
        @click="reload"
        >放弃输入并刷新</el-button
      >
    </div>
  </section>
</template>
<style scoped lang="scss">
.handling {
  padding: 14px;
  margin-top: 16px;
  font-size: 13px;
  line-height: 1.6;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-md);

  header,
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  header .el-button {
    margin-left: auto;
  }

  .buttons .el-button {
    margin: 0;
  }

  .buttons,
  p,
  .error,
  form {
    margin-top: 10px;
  }

  label {
    display: block;
    margin-bottom: 6px;
  }

  p {
    color: var(--el-text-color-secondary);
  }

  .note {
    color: var(--el-text-color-primary);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .error {
    color: var(--el-color-danger);
  }
}
</style>
