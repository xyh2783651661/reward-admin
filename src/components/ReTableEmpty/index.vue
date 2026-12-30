<script setup lang="ts">
withDefaults(
  defineProps<{
    error?: string;
    filtered?: boolean;
    title?: string;
    hint?: string;
  }>(),
  { error: "", filtered: false, title: "暂无数据", hint: "" }
);

const emit = defineEmits<{
  (e: "retry"): void;
  (e: "reset"): void;
}>();
</script>

<template>
  <div class="re-table-empty" role="status">
    <template v-if="error">
      <p class="re-table-empty__title re-table-empty__title--error">
        数据加载失败
      </p>
      <p class="re-table-empty__desc">{{ error }}</p>
      <el-button type="primary" size="small" plain @click="emit('retry')">
        重新加载
      </el-button>
    </template>
    <template v-else-if="filtered">
      <p class="re-table-empty__title">没有符合条件的记录</p>
      <p class="re-table-empty__desc">试试放宽时间范围或清除部分筛选条件</p>
      <el-button size="small" @click="emit('reset')">清除筛选</el-button>
    </template>
    <template v-else>
      <p class="re-table-empty__title">{{ title }}</p>
      <p v-if="hint" class="re-table-empty__desc">{{ hint }}</p>
    </template>
  </div>
</template>

<style scoped>
.re-table-empty {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: 32px 16px;
  line-height: 1.5;
}

.re-table-empty__title {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.re-table-empty__title--error {
  color: var(--el-color-danger);
}

.re-table-empty__desc {
  max-width: 420px;
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}
</style>
