<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { hasPerms } from "@/utils/auth";
import { businessTarget, sourceName, type Origin } from "./utils/business";
const props = defineProps<{ row: Origin }>();
const emit = defineEmits<{ navigate: [] }>();
const router = useRouter();
const target = computed(() => {
  const item = businessTarget(props.row);
  if (!item || !router.hasRoute(item.name)) return null;
  if (item.name === "MailSendTask" && !hasPerms("config:mailTask:query"))
    return null;
  return item;
});
async function open() {
  const item = target.value;
  if (!item) return;
  const failure = await router.push({ name: item.name, query: item.query });
  if (!failure) emit("navigate");
}
</script>
<template>
  <div v-if="row.source" class="notice-business">
    <el-tag size="small" effect="plain">{{ sourceName(row.source) }}</el-tag>
    <span v-if="Number(row.repeatCount) > 0"
      >累计 {{ Number(row.repeatCount) + 1 }} 次 · 最近
      {{ row.lastRepeatTime?.replace("T", " ") }}</span
    >
    <el-button v-if="target" type="primary" link @click="open">{{
      target.label
    }}</el-button>
    <span v-if="!target && businessTarget(row)?.name === 'PublishPlatform'"
      >请联系发布平台管理员，在 YouTube worker 更新授权并复核时间。</span
    >
  </div>
</template>
<style scoped>
.notice-business {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 10px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
