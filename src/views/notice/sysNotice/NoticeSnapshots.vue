<script setup lang="ts">
import { fieldsChanged } from "./utils/model";
import type { Entry } from "./utils/records";
import NoticePreview from "./NoticePreview.vue";
defineProps<{ item: Entry }>();
</script>
<template>
  <p v-if="item.action?.startsWith('ALERT_')" class="handling-note">
    {{ item.after?.content || "未填写备注" }}
  </p>
  <div v-else-if="item.action === 'AUTO_REPEAT'" class="record-snapshot">
    <p>
      已合并到原公告，未重复推送。<span v-if="item.after?.reference"
        >关联编号 {{ item.after.reference }}</span
      >
    </p>
  </div>
  <div v-else class="record-snapshot">
    <p v-if="item.before && item.after">
      变更项
      {{ fieldsChanged(item.before, item.after).join("、") || "仅更新版本" }}
    </p>
    <template v-if="item.before"
      ><h4>操作前 · v{{ item.before.version }}</h4>
      <NoticePreview :row="item.before"
    /></template>
    <template v-if="item.after"
      ><h4>操作后 · v{{ item.after.version }}</h4>
      <NoticePreview :row="item.after"
    /></template>
    <p v-if="!item.before && !item.after">此记录没有可用快照</p>
  </div>
</template>
<style scoped>
.handling-note {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.record-snapshot h4 {
  margin: 10px 0 5px;
  font-weight: 600;
}

.record-snapshot p {
  margin: 8px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
