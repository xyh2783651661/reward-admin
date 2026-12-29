<script setup lang="ts">
import { ref, watch } from "vue";
import { getVisionStats, type VisionStats } from "@/api/daily-image";
import { getErrorMessage, resultData } from "@/utils/error";
import { visionCoverage } from "./vision";

const props = defineProps<{
  date?: string;
  status?: number;
  revision: number;
}>();
const emit = defineEmits<{ filter: [date: string, status?: number] }>();
const stats = ref<VisionStats>();
const error = ref("");
const fields = [
  { key: "total", label: "全部", status: undefined },
  { key: "done", label: "已生成", status: 1 },
  { key: "pending", label: "待生成", status: 0 },
  { key: "failed", label: "失败", status: 2 }
] as const;
let sequence = 0;
async function load() {
  const request = ++sequence;
  error.value = "";
  stats.value = undefined;
  try {
    const data = resultData(await getVisionStats(props.date || undefined));
    if (request !== sequence) return;
    if (!data?.date) throw new Error("未收到当日统计");
    stats.value = data;
  } catch (e) {
    if (request === sequence) error.value = getErrorMessage(e, "统计加载失败");
  }
}
watch(() => [props.date, props.revision], load, { immediate: true });
</script>
<template>
  <section class="vision" aria-label="视觉描述覆盖统计">
    <template v-if="stats">
      <div class="headline">
        <strong
          >{{ stats.date }} 入库 · 视觉覆盖 {{ visionCoverage(stats) }}</strong
        >
        <small>按当日全库统计，点击数字可清除其他筛选并查看图片</small>
      </div>
      <div class="counts">
        <button
          v-for="field in fields"
          :key="field.key"
          type="button"
          :aria-pressed="date === stats.date && field.status === status"
          @click="emit('filter', stats.date, field.status)"
        >
          {{ field.label }}
          <b :class="{ failed: field.key === 'failed' && stats.failed > 0 }">{{
            stats[field.key]
          }}</b>
        </button>
      </div>
    </template>
    <template v-else-if="error"
      ><span>{{ error }}</span
      ><el-button link type="primary" @click="load"
        >重试统计</el-button
      ></template
    >
    <span v-else>正在统计视觉描述覆盖率…</span>
  </section>
</template>
<style scoped lang="scss">
.vision {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  margin-bottom: 12px;
  font-size: 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-lg);
}

.headline {
  display: grid;
  gap: 4px;
}

small {
  color: var(--el-text-color-regular);
}

.counts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

button {
  padding: 7px 12px;
  font: inherit;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: var(--el-fill-color-light);
  border: 1px solid transparent;
  border-radius: 8px;
}

button:hover,
button[aria-pressed="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-5);
}

b {
  margin-left: 4px;
  font-variant-numeric: tabular-nums;
}

.failed {
  color: var(--el-color-danger);
}

@media (width <= 720px) {
  .counts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }
}
</style>
