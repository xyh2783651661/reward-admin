<script setup lang="ts">
import { ReSelect, type SelectOption } from "@/components/ReSelect";
import NoticePreview from "./NoticePreview.vue";
import { editor, platforms } from "./utils/model";
import { useMediaQuery } from "@vueuse/core";
import { computed, ref } from "vue";
import { formRules } from "./utils/rule";
import type { FormProps } from "./utils/types";

const props = withDefaults(defineProps<FormProps>(), {
  formInline: () => editor()
});
const narrow = useMediaQuery("(max-width: 600px)");
const ruleFormRef = ref();
const newFormInline = ref(props.formInline);

const templates = [
  {
    name: "系统维护",
    title: "系统维护通知",
    content: "维护时间：\n影响范围：\n维护期间请提前保存工作。",
    priority: 7,
    noticeType: 2
  },
  {
    name: "功能更新",
    title: "新版本功能更新",
    content: "本次更新内容：\n使用方法：\n如有问题，请反馈。",
    priority: 5,
    noticeType: 1
  },
  {
    name: "活动提醒",
    title: "活动报名提醒",
    content: "活动时间：\n参与方式：\n报名截止时间：",
    priority: 5,
    noticeType: 3
  }
];
function applyTemplate({
  title,
  content,
  priority,
  noticeType
}: (typeof templates)[number]) {
  const data = newFormInline.value;
  if (!data.id && !data.title && !data.content)
    Object.assign(data, { title, content, priority, noticeType });
}

const priorityTip = computed(() => {
  const priority = Number(newFormInline.value.priority);
  if (priority >= 9)
    return "紧急公告会以最高视觉优先级出现在通知中心，请谨慎使用。";
  if (priority >= 7) return "警告公告适合维护、异常、风险类通知。";
  return "普通/信息公告适合版本更新、配置同步等常规内容。";
});

function getRef() {
  return ruleFormRef.value;
}

defineExpose({ getRef });

const priorityOptions: SelectOption[] = [
  { label: "信息", value: 4 },
  { label: "普通", value: 5 },
  { label: "警告", value: 7 },
  { label: "紧急", value: 9 }
];
</script>

<template>
  <el-form
    ref="ruleFormRef"
    :model="newFormInline"
    :rules="formRules"
    :label-position="narrow ? 'top' : 'right'"
    label-width="96px"
    class="notice-form"
  >
    <section class="notice-form-section">
      <div class="notice-section-title">
        <span>基础信息</span>
        <small>决定用户在通知中心看到的标题与摘要</small>
      </div>

      <el-form-item
        v-if="
          !newFormInline.id && !newFormInline.title && !newFormInline.content
        "
        label="快速填写"
      >
        <el-button
          v-for="item in templates"
          :key="item.name"
          size="small"
          @click="applyTemplate(item)"
          >{{ item.name }}</el-button
        >
      </el-form-item>
      <el-form-item label="公告标题" prop="title">
        <el-input
          v-model="newFormInline.title"
          maxlength="60"
          show-word-limit
          clearable
          placeholder="例如：系统升级维护通知"
        />
      </el-form-item>

      <el-form-item label="公告内容" prop="content">
        <el-input
          v-model="newFormInline.content"
          type="textarea"
          maxlength="500"
          show-word-limit
          :rows="5"
          placeholder="请说明公告背景、影响范围、用户需要关注或执行的动作"
        />
      </el-form-item>

      <el-row :gutter="16">
        <el-col :xs="24" :sm="24">
          <el-form-item label="公告类型" prop="noticeType">
            <el-radio-group v-model="newFormInline.noticeType">
              <el-radio-button :value="1">功能更新</el-radio-button>
              <el-radio-button :value="2">系统通知</el-radio-button
              ><el-radio-button :value="3">活动公告</el-radio-button>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="优先级" prop="priority">
            <ReSelect
              v-model="newFormInline.priority"
              placeholder="请选择优先级"
              :options="priorityOptions"
            />
          </el-form-item>
        </el-col>
      </el-row>
      <el-alert :title="priorityTip" type="info" show-icon :closable="false" />
    </section>

    <section class="notice-form-section">
      <div class="notice-section-title">
        <span>投放策略</span>
        <small>按平台和最低版本控制公告可见范围</small>
      </div>

      <el-form-item label="目标平台" prop="platformMask">
        <el-checkbox-group
          v-model="newFormInline.platformMask"
          class="platform-checkboxes"
        >
          <el-checkbox-button
            v-for="item in platforms"
            :key="item.value"
            :value="item.value"
            >{{ item.label }}</el-checkbox-button
          >
        </el-checkbox-group>
      </el-form-item>

      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="最低版本" prop="minVersion">
            <el-input
              v-model="newFormInline.minVersion"
              maxlength="20"
              clearable
              placeholder="留空表示全版本可见，例如 1.0.0"
            />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <small>操作人由系统根据登录账号自动记录。</small>
        </el-col>
      </el-row>
    </section>

    <section class="notice-form-section">
      <div class="notice-section-title">
        <span>生命周期</span>
        <small>发布时间与下线时间会影响顶部通知中心展示</small>
      </div>

      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="发布时间" prop="publishTime">
            <el-date-picker
              v-model="newFormInline.publishTime"
              type="datetime"
              placeholder="不填则由发布动作决定"
              format="YYYY-MM-DD HH:mm:ss"
              value-format="YYYY-MM-DD HH:mm:ss"
              class="w-full!"
            />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="下线时间" prop="offlineTime">
            <el-date-picker
              v-model="newFormInline.offlineTime"
              type="datetime"
              placeholder="不填表示长期有效"
              format="YYYY-MM-DD HH:mm:ss"
              value-format="YYYY-MM-DD HH:mm:ss"
              class="w-full!"
            />
          </el-form-item>
        </el-col>
      </el-row>
    </section>
    <el-collapse
      ><el-collapse-item title="收件预览"
        ><NoticePreview :row="newFormInline" /></el-collapse-item
    ></el-collapse>
  </el-form>
</template>

<style lang="scss" scoped>
.notice-form {
  .notice-form-section {
    padding: 16px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--ra-radius-lg);

    & + .notice-form-section {
      margin-top: 14px;
    }
  }

  .notice-section-title {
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

  .platform-checkboxes {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  :deep(.el-checkbox-button__inner) {
    border-left: var(--el-border);
    border-radius: var(--ra-radius-md);
  }

  :deep(.el-checkbox-button:first-child .el-checkbox-button__inner),
  :deep(.el-checkbox-button:last-child .el-checkbox-button__inner) {
    border-radius: var(--ra-radius-md);
  }
}
</style>
