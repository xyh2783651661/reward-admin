<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { getAccessLocationQuality, type LocationQuality } from "@/api/logs";
import { getErrorMessage, resultData } from "@/utils/error";
import { locationOptions, locationRate, validQuality } from "./location";

const props = defineProps<{ status: string; range?: string[] | null }>();
const emit = defineEmits<{
  inspect: [data: LocationQuality, status: string];
  clear: [];
}>();
const summary = ref<LocationQuality>();
const busy = ref(false);
const error = ref("");
const current = computed(
  () => locationOptions.find(item => item.value === props.status)?.label
);

async function refresh() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const data = resultData(await getAccessLocationQuality());
    if (!validQuality(data)) throw new Error("定位统计不完整");
    summary.value = data;
  } catch (e) {
    summary.value = undefined;
    error.value = getErrorMessage(e, "定位统计读取失败");
  } finally {
    busy.value = false;
  }
}
onMounted(refresh);
</script>

<template>
  <section class="quality" aria-label="IP 定位质量">
    <div class="overview">
      <div class="heading">
        <strong>近 24 小时定位率</strong>
        <b v-if="summary">{{ locationRate(summary) }}</b>
        <el-button link type="primary" :loading="busy" @click="refresh">{{
          error ? "重试" : "刷新统计"
        }}</el-button>
      </div>
      <div v-if="error" role="alert">{{ error }}</div>
      <small v-else
        >按访问记录统计，排除本地和缺少 IP 的记录。未知含待补全记录。</small
      >
    </div>
    <div v-if="summary" class="buckets">
      <button
        v-for="item in locationOptions"
        :key="item.value"
        type="button"
        :disabled="busy || !summary[item.key]"
        :aria-pressed="
          status === item.value &&
          range?.[0] === summary.startTime &&
          range?.[1] === summary.endTime
        "
        :title="
          '清除其他筛选，查看' +
          summary.startTime +
          ' 至 ' +
          summary.endTime +
          ' 的' +
          item.label +
          '记录'
        "
        @click="emit('inspect', summary, item.value)"
      >
        <span>{{ item.label }}</span
        ><strong>{{ summary[item.key].toLocaleString() }}</strong>
      </button>
    </div>
    <div v-if="current" class="scope">
      <span>定位状态 · {{ current }}</span>
      <span v-if="range?.[0] && range?.[1]"
        >{{ range[0] }} 至 {{ range[1] }}</span
      >
      <el-button link type="primary" @click="emit('clear')">清除筛选</el-button>
    </div>
  </section>
</template>

<style lang="scss" scoped>
.quality {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  align-items: center;
  padding: 14px 18px;
  margin-bottom: 12px;
  background: var(--el-bg-color);
  border-radius: 8px;
}

.overview {
  flex: 1 1 300px;
}

.heading,
.scope {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  font-size: 14px;
}

.heading b {
  font-size: 20px;
  color: var(--el-color-primary);
}

.scope {
  flex-basis: 100%;
  color: var(--el-color-primary);
}

small,
.buckets span {
  font-size: 12px;
  color: var(--el-text-color-regular);
}

[role="alert"] {
  font-size: 13px;
  color: var(--el-color-danger);
}

.buckets {
  display: grid;
  flex: 2 1 440px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;

  button {
    display: flex;
    flex-direction: column;
    gap: 2px;
    align-items: flex-start;
    padding: 6px 12px;
    color: var(--el-text-color-primary);
    cursor: pointer;
    background: var(--el-fill-color-lighter);
    border: 1px solid transparent;
    border-radius: 6px;

    &:disabled {
      cursor: default;
    }

    &:hover:not(:disabled),
    &[aria-pressed="true"] {
      background: var(--el-color-primary-light-9);
      border-color: var(--el-color-primary);
    }
  }

  strong {
    font-size: 17px;
    font-variant-numeric: tabular-nums;
  }
}

@media (width <= 600px) {
  .quality {
    padding: 12px;
  }

  .buckets {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
