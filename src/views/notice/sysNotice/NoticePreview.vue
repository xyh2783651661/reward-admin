<script setup lang="ts">
import { targets } from "./utils/model";
import type { FormItemProps } from "./utils/types";
defineProps<{ row: FormItemProps }>();
const types: Record<number, string> = {
  1: "功能更新",
  2: "系统通知",
  3: "活动公告"
};
const priorities: Record<number, string> = {
  4: "信息",
  5: "普通",
  7: "警告",
  9: "紧急"
};
</script>
<template>
  <section class="notice-preview">
    <div class="preview-meta">
      <el-tag size="small">{{
        types[Number(row.noticeType)] || "公告"
      }}</el-tag>
      <el-tag
        size="small"
        :type="
          Number(row.priority) >= 9
            ? 'danger'
            : Number(row.priority) >= 7
              ? 'warning'
              : 'info'
        "
        >{{ priorities[Number(row.priority)] || row.priority }}</el-tag
      >
    </div>
    <h3>{{ row.title?.trim() || "未填写标题" }}</h3>
    <div class="preview-body">{{ row.content?.trim() || "未填写正文" }}</div>
    <footer>
      <div>
        {{
          targets(row.platformMask || 15)
            .map(item => item.label)
            .join(" · ") || "尚未选择平台"
        }}
        · {{ row.minVersion ? "最低版本 " + row.minVersion : "全版本" }}
      </div>
      <div>
        {{ row.publishTime?.replace("T", " ") || "发布后立即展示" }} 至
        {{ row.offlineTime?.replace("T", " ") || "长期有效" }}
      </div>
    </footer>
  </section>
</template>
<style scoped lang="scss">
.notice-preview {
  box-sizing: border-box;
  padding: 16px;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
  background: var(--el-fill-color-extra-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-md);

  h3 {
    margin: 10px 0;
    font-size: 17px;
    font-weight: 600;
    line-height: 1.5;
  }

  footer {
    padding-top: 10px;
    margin-top: 14px;
    font-size: 13px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
    border-top: 1px solid var(--el-border-color);
  }
}

.preview-body {
  max-height: 32vh;
  overflow: auto;
  font-size: 14px;
  line-height: 1.8;
  white-space: pre-wrap;
}

.preview-meta {
  display: flex;
  gap: 8px;
}
</style>
