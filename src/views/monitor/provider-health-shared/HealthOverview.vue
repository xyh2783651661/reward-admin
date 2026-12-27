<script setup lang="ts">
import { computed } from "vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import { formatUpdatedAgo } from "./useBoardAutoRefresh";

import Refresh from "~icons/ep/refresh";
import Search from "~icons/ep/search";

defineOptions({ name: "HealthOverview" });

export interface HealthOverviewStats {
  totalProviders: number;
  upCount: number;
  warnCount: number;
  downCount: number;
  suspendedCount: number;
  todayCheckCount: number;
  todayFailCount: number;
  openAlertCount: number;
}

const props = withDefaults(
  defineProps<{
    stats: HealthOverviewStats;
    providers: { enabled: boolean; status: string }[];
    filter: string;
    /** 「供应商」「来源」等实体称呼 */
    entityLabel?: string;
    refreshing?: boolean;
    lastUpdated?: number | null;
    now: number;
    countdown: number;
  }>(),
  { entityLabel: "供应商", refreshing: false, lastUpdated: null }
);

const keyword = defineModel<string>("keyword", { default: "" });
const autoRefresh = defineModel<boolean>("autoRefresh", { default: false });

const emit = defineEmits<{
  (e: "filter", value: string): void;
  (e: "refresh"): void;
  (e: "view-alerts"): void;
}>();

const segments = computed(() => {
  const s = props.stats;
  return [
    { key: "UP", label: "正常", count: s.upCount, tone: "success" },
    { key: "WARN", label: "预警", count: s.warnCount, tone: "warning" },
    { key: "DOWN", label: "停机", count: s.downCount, tone: "danger" },
    {
      key: "SUSPENDED",
      label: "已暂停",
      count: s.suspendedCount,
      tone: "info"
    }
  ];
});

const segmentTotal = computed(() =>
  segments.value.reduce((sum, seg) => sum + seg.count, 0)
);

/** 可用率只统计参与调度的（不含暂停） */
const activeRows = computed(() =>
  props.providers.filter(item => item.enabled && item.status !== "SUSPENDED")
);
const availability = computed(() => {
  const active = activeRows.value.length;
  if (!active) return null;
  return (
    Math.round(
      (activeRows.value.filter(item => item.status === "UP").length / active) *
        1000
    ) / 10
  );
});

const abnormalCount = computed(
  () => props.stats.warnCount + props.stats.downCount
);

const verdict = computed(() => {
  if (!props.providers.length) return { text: "暂无数据", tone: "info" };
  if (!activeRows.value.length)
    return { text: "无已启用且未暂停的来源", tone: "info" };
  const down = activeRows.value.filter(row => row.status === "DOWN").length;
  const warn = activeRows.value.filter(row => row.status === "WARN").length;
  if (down)
    return { text: down + " 个" + props.entityLabel + "停机", tone: "danger" };
  if (warn)
    return { text: warn + " 个" + props.entityLabel + "预警", tone: "warning" };
  if (activeRows.value.some(row => row.status !== "UP"))
    return { text: "存在未知状态", tone: "info" };
  return { text: "启用中均正常", tone: "success" };
});

const failRate = computed(() => {
  const { todayCheckCount, todayFailCount } = props.stats;
  if (!todayCheckCount) return null;
  return Math.round((todayFailCount / todayCheckCount) * 1000) / 10;
});

const failRateTone = computed(() => {
  if (failRate.value == null) return "";
  if (failRate.value >= 20) return "is-danger";
  if (failRate.value >= 5) return "is-warning";
  return "is-success";
});

const updatedText = computed(() =>
  formatUpdatedAgo(props.lastUpdated, props.now)
);

function segmentWidth(count: number) {
  if (!segmentTotal.value) return "0%";
  return `${(count / segmentTotal.value) * 100}%`;
}

function onKeywordKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") keyword.value = "";
}
</script>

<template>
  <section class="health-overview" aria-label="健康概览">
    <div class="health-overview__summary">
      <div class="availability" :class="`is-${verdict.tone}`">
        <span class="availability__label">启用中可用率</span>
        <span class="availability__value">
          <template v-if="availability != null">
            {{ availability }}<small>%</small>
          </template>
          <template v-else>-</template>
        </span>
        <span class="availability__verdict">
          <span class="availability__dot" aria-hidden="true" />
          {{ verdict.text }}
        </span>
      </div>

      <div class="distribution">
        <div class="distribution__head">
          <span>状态分布</span>
          <button
            type="button"
            class="distribution__all"
            :class="{ 'is-active': filter === 'all' }"
            @click="emit('filter', 'all')"
          >
            全部 {{ stats.totalProviders }}
          </button>
          <button
            type="button"
            class="distribution__all is-abnormal"
            :class="{
              'is-active': filter === 'abnormal',
              'is-zero': abnormalCount === 0
            }"
            :disabled="abnormalCount === 0 && filter !== 'abnormal'"
            @click="emit('filter', 'abnormal')"
          >
            仅看异常 {{ abnormalCount }}
          </button>
        </div>

        <div
          class="distribution__bar"
          role="img"
          :aria-label="
            segments.map(seg => `${seg.label} ${seg.count}`).join('，')
          "
        >
          <template v-for="seg in segments" :key="seg.key">
            <button
              v-if="seg.count > 0"
              type="button"
              class="distribution__segment"
              :class="[
                `is-${seg.tone}`,
                { 'is-dimmed': filter !== 'all' && filter !== seg.key }
              ]"
              :style="{ width: segmentWidth(seg.count) }"
              :title="`${seg.label} ${seg.count}，点击筛选`"
              @click="emit('filter', seg.key)"
            />
          </template>
          <span v-if="segmentTotal === 0" class="distribution__empty" />
        </div>

        <div class="distribution__legend" role="group" aria-label="按状态筛选">
          <button
            v-for="seg in segments"
            :key="seg.key"
            type="button"
            class="legend-item"
            :class="[`is-${seg.tone}`, { 'is-active': filter === seg.key }]"
            :disabled="seg.count === 0 && filter !== seg.key"
            @click="emit('filter', seg.key)"
          >
            <span class="legend-item__swatch" aria-hidden="true" />
            {{ seg.label }}
            <strong>{{ seg.count }}</strong>
          </button>
        </div>
      </div>

      <dl class="kpis">
        <div class="kpi">
          <dt>今日检测</dt>
          <dd>{{ stats.todayCheckCount.toLocaleString() }}</dd>
        </div>
        <div class="kpi">
          <dt title="今日失败次数除以全部检测次数，含无结果">今日失败占比</dt>
          <dd :class="failRateTone">
            {{ failRate != null ? `${failRate}%` : "-" }}
            <small v-if="stats.todayFailCount">
              {{ stats.todayFailCount }} 次
            </small>
          </dd>
        </div>
        <button
          type="button"
          class="kpi is-link"
          :class="{ 'is-alerting': stats.openAlertCount > 0 }"
          @click="emit('view-alerts')"
        >
          <dt>未解决告警</dt>
          <dd>{{ stats.openAlertCount }}</dd>
        </button>
      </dl>
    </div>

    <div class="health-overview__toolbar">
      <el-input
        v-model="keyword"
        class="toolbar-search"
        :prefix-icon="useRenderIcon(Search)"
        :placeholder="`搜索${entityLabel}名称`"
        clearable
        :aria-label="`搜索${entityLabel}名称`"
        @keydown="onKeywordKeydown"
      />
      <slot name="toolbar" />
      <div class="toolbar-spacer" />
      <span class="toolbar-updated" aria-live="polite">{{ updatedText }}</span>
      <div class="toolbar-auto">
        <el-switch v-model="autoRefresh" size="small" aria-label="自动刷新" />
        <span>
          自动刷新
          <em v-if="autoRefresh">{{ countdown }}s</em>
        </span>
      </div>
      <el-button
        :icon="useRenderIcon(Refresh)"
        :loading="refreshing"
        @click="emit('refresh')"
      >
        刷新
      </el-button>
    </div>
  </section>
</template>

<style lang="scss" scoped>
@keyframes overview-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone) 25%, transparent);
  }

  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--tone) 5%, transparent);
  }
}

@media (width <= 1100px) {
  .health-overview__summary {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .availability {
    padding-right: 0;
    padding-bottom: 12px;
    border-right: none;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .kpis {
    flex-wrap: wrap;
  }
}

@media (width <= 640px) {
  .toolbar-search {
    width: 100%;
  }
}

.health-overview {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.health-overview__summary {
  display: grid;
  grid-template-columns: minmax(180px, 220px) minmax(0, 1fr) auto;
  gap: 24px;
  align-items: stretch;
  padding: 16px 20px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-lg);
}

/* ===== 可用率 ===== */
.availability {
  --tone: var(--el-color-info);

  display: flex;
  flex-direction: column;
  gap: 2px;
  justify-content: center;
  padding-right: 24px;
  border-right: 1px solid var(--el-border-color-lighter);

  &.is-success {
    --tone: var(--el-color-success);
  }

  &.is-warning {
    --tone: var(--el-color-warning);
  }

  &.is-danger {
    --tone: var(--el-color-danger);
  }
}

.availability__label {
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.availability__value {
  font-size: 32px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  color: var(--el-text-color-primary);

  small {
    margin-left: 2px;
    font-size: var(--ra-font-md);
    font-weight: 500;
    color: var(--el-text-color-secondary);
  }
}

.availability__verdict {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: var(--ra-font-sm);
  font-weight: 500;
  color: var(--tone);
}

.availability__dot {
  width: 8px;
  height: 8px;
  background: var(--tone);
  border-radius: 50%;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone) 20%, transparent);

  .availability.is-danger & {
    animation: overview-pulse 1.6s infinite;
  }
}

/* ===== 分布条 ===== */
.distribution {
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: center;
  min-width: 0;
}

.distribution__head {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);

  > span {
    margin-right: auto;
  }
}

.distribution__all {
  padding: 2px 10px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--el-border-color);
  border-radius: 999px;
  transition:
    color 0.2s,
    border-color 0.2s,
    background 0.2s;

  &:hover:not(:disabled) {
    color: var(--el-color-primary);
    border-color: var(--el-color-primary);
  }

  &.is-active {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-color: var(--el-color-primary);
  }

  &.is-abnormal.is-active {
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
    border-color: var(--el-color-danger);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
}

.distribution__bar {
  display: flex;
  gap: 2px;
  height: 10px;
  overflow: hidden;
  background: var(--el-fill-color);
  border-radius: 999px;
}

.distribution__segment {
  min-width: 6px;
  padding: 0;
  cursor: pointer;
  border: none;
  transition:
    width 0.5s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.2s,
    filter 0.2s;

  &.is-success {
    background: var(--el-color-success);
  }

  &.is-warning {
    background: var(--el-color-warning);
  }

  &.is-danger {
    background: var(--el-color-danger);
  }

  &.is-info {
    background: var(--el-color-info-light-5);
  }

  &:hover {
    filter: brightness(1.1);
  }

  &.is-dimmed {
    opacity: 0.25;
  }
}

.distribution__empty {
  flex: 1;
}

.distribution__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 6px;
}

.legend-item {
  --tone: var(--el-color-info);

  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 3px 10px 3px 8px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--ra-radius-md);
  transition:
    background 0.2s,
    border-color 0.2s;

  strong {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-primary);
  }

  &.is-success {
    --tone: var(--el-color-success);
  }

  &.is-warning {
    --tone: var(--el-color-warning);
  }

  &.is-danger {
    --tone: var(--el-color-danger);
  }

  &.is-info {
    --tone: var(--el-color-info-light-5);
  }

  &:hover:not(:disabled) {
    background: var(--el-fill-color-light);
  }

  &.is-active {
    background: color-mix(in srgb, var(--tone) 12%, transparent);
    border-color: var(--tone);
  }

  &:disabled {
    cursor: default;
    opacity: 0.45;
  }
}

.legend-item__swatch {
  width: 8px;
  height: 8px;
  background: var(--tone);
  border-radius: 2px;
}

/* ===== KPI ===== */
.kpis {
  display: flex;
  gap: 4px;
  align-items: stretch;
  margin: 0;
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 4px;
  justify-content: center;
  min-width: 104px;
  padding: 8px 14px;
  text-align: left;
  background: var(--el-fill-color-lighter);
  border: 1px solid transparent;
  border-radius: var(--ra-radius-md);

  dt {
    font-size: var(--ra-font-xs);
    color: var(--el-text-color-secondary);
  }

  dd {
    margin: 0;
    font-size: var(--ra-font-xl);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-primary);

    small {
      margin-left: 4px;
      font-size: var(--ra-font-xs);
      font-weight: 400;
      color: var(--el-text-color-secondary);
    }

    &.is-success {
      color: var(--el-color-success);
    }

    &.is-warning {
      color: var(--el-color-warning);
    }

    &.is-danger {
      color: var(--el-color-danger);
    }
  }

  &.is-link {
    font: inherit;
    cursor: pointer;
    transition:
      border-color 0.2s,
      background 0.2s;

    &:hover {
      border-color: var(--el-color-primary-light-5);
    }
  }

  &.is-alerting {
    background: var(--el-color-warning-light-9);

    dd {
      color: var(--el-color-warning);
    }
  }
}

/* ===== 工具栏 ===== */
.health-overview__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.toolbar-search {
  width: 240px;
}

.toolbar-spacer {
  flex: 1;
}

.toolbar-updated {
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.toolbar-auto {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: var(--ra-font-sm);
  color: var(--el-text-color-regular);

  em {
    display: inline-block;
    min-width: 28px;
    font-style: normal;
    font-variant-numeric: tabular-nums;
    color: var(--el-color-primary);
  }
}
</style>
