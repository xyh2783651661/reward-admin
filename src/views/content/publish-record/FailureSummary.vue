<script setup lang="ts">
import { computed } from "vue";
import type { PublishRecordStats } from "@/api/publish-record";
import type { RecordScope } from "./summary";
const props = defineProps<{
  stats?: PublishRecordStats;
  scope: RecordScope;
  loading: boolean;
  error: string;
}>();
defineEmits<{
  filter: [selection: { platformCode?: string; errorType?: string }];
  retry: [];
}>();
const platforms = computed(
  () =>
    props.stats?.platformStats?.filter(
      x => x.platformCode && Number(x.failedCount) > 0
    ) ?? []
);
const reasons = computed(() => props.stats?.errorTypeStats ?? []);
</script>
<template>
  <section class="overview" aria-label="发布概览" :aria-busy="loading">
    <div class="summary">
      <div>
        <span class="heading">发布概览</span>
        <span class="period"
          >{{ scope.startDate }} 至 {{ scope.endDate }} ·
          {{ scope.platformCode || "全部平台"
          }}{{ scope.packageId ? " · 包 #" + scope.packageId : "" }} ·
          统计全部结果的发布尝试</span
        >
      </div>
      <span v-if="loading" class="period">统计中…</span>
      <span v-else-if="error" role="alert"
        >{{ error }}
        <el-button link type="primary" @click="$emit('retry')"
          >重试</el-button
        ></span
      >
      <template v-else-if="stats">
        <div v-if="Number(stats.total) > 0" class="counts">
          <span
            >总计 <b>{{ stats.total }}</b></span
          >
          <span
            >成功 <b class="success">{{ stats.successCount }}</b></span
          >
          <button
            v-if="Number(stats.failedCount) > 0"
            type="button"
            class="failed"
            @click="$emit('filter', {})"
          >
            查看失败 {{ stats.failedCount }} →
          </button>
          <span v-else class="success">无失败记录</span>
        </div>
        <span v-else class="period">这段时间暂无发布记录</span>
      </template>
    </div>
    <div v-if="platforms.length || reasons.length" class="breakdown">
      <div v-if="platforms.length" class="dimension">
        <span>失败平台</span>
        <button
          v-for="item in platforms"
          :key="item.platformCode"
          type="button"
          @click="$emit('filter', { platformCode: item.platformCode })"
        >
          {{ item.platformName || item.platformCode }}
          <b>{{ item.failedCount }}</b>
        </button>
      </div>
      <div v-if="reasons.length" class="dimension">
        <span>失败原因</span>
        <button
          v-for="item in reasons"
          :key="item.errorType"
          type="button"
          @click="$emit('filter', { errorType: item.errorType })"
        >
          {{ item.errorTypeLabel }} <b>{{ item.count }}</b>
        </button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.overview {
  padding: 14px 18px;
  margin-bottom: 12px;
  font-size: 14px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-lg);
}

.summary,
.counts,
.dimension,
.breakdown {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  align-items: center;
}

.summary {
  justify-content: space-between;
}

.heading {
  margin-right: 12px;
  font-weight: 600;
}

.period,
.dimension > span {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.counts b {
  margin-left: 5px;
  font-size: 17px;
  font-variant-numeric: tabular-nums;
}

.success {
  color: var(--el-color-success);
}

.breakdown {
  padding-top: 10px;
  margin-top: 10px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.dimension {
  gap: 6px;
}

.dimension > span {
  margin-right: 6px;
}

button {
  padding: 5px 9px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: var(--el-fill-color-light);
  border: 1px solid transparent;
  border-radius: 6px;
}

button b {
  margin-left: 6px;
  color: var(--el-text-color-primary);
}

button:hover,
button:focus-visible {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary);
}

.failed {
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
}

@media (width<=640px) {
  .period {
    display: block;
    margin-top: 6px;
  }

  .counts {
    gap: 8px 12px;
  }
}
</style>
