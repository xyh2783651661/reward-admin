<script setup lang="ts">
import type { SummaryTrend, WorkbenchSummaryCard } from "@/api/workbench";

defineProps<{
  cards: WorkbenchSummaryCard[];
  loading: boolean;
  error: string;
}>();

defineEmits<{ navigate: [path?: string]; retry: [] }>();

/** 失败、异常、告警类指标上升代表恶化，需要反转涨跌配色。 */
const NEGATIVE_METRIC = /fail|error|alert|abnormal|exception|timeout/i;

function formatNumber(value: number | null) {
  if (value == null) return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  return number.toLocaleString("zh-CN", {
    maximumFractionDigits: Number.isInteger(number) ? 0 : 1
  });
}

function formatDelta(card: WorkbenchSummaryCard) {
  if (card.delta == null) return "";
  if (card.delta === 0) return "持平";
  const sign = card.delta > 0 ? "+" : "-";
  return `${sign}${formatNumber(Math.abs(card.delta))}${card.unit === "%" ? " 个百分点" : (card.unit ?? "")}`;
}

function deltaTone(card: WorkbenchSummaryCard) {
  if (card.trend === "flat" || !card.delta || card.key === "effectiveRequests")
    return "is-flat";
  const improving =
    (card.trend === "up") !== NEGATIVE_METRIC.test(card.key ?? "");
  return improving ? "is-good" : "is-bad";
}

const trendIcon: Record<SummaryTrend, string> = {
  up: "ri:arrow-right-up-line",
  down: "ri:arrow-right-down-line",
  flat: "ri:subtract-line"
};
</script>

<template>
  <section v-loading="loading" class="kpis" aria-label="核心指标">
    <div v-if="error" class="kpis__state">
      <IconifyIconOnline icon="ri:error-warning-line" />
      <span>{{ error }}</span>
      <el-button size="small" type="primary" text @click="$emit('retry')">
        重试
      </el-button>
    </div>

    <template v-else>
      <component
        :is="card.path ? 'button' : 'div'"
        v-for="card in cards"
        :key="card.key"
        :type="card.path ? 'button' : undefined"
        class="kpi"
        :class="{ 'is-clickable': card.path }"
        :title="card.description"
        @click="$emit('navigate', card.path)"
      >
        <span class="kpi__label">
          <i class="kpi__swatch" :style="{ background: card.color }" />
          {{ card.label }}
          <IconifyIconOnline
            v-if="card.path"
            icon="ri:arrow-right-s-line"
            class="kpi__go"
            aria-hidden="true"
          />
        </span>
        <strong class="kpi__value">
          {{ formatNumber(card.value) }}
          <small v-if="card.value != null && card.unit">{{ card.unit }}</small>
        </strong>
        <span class="kpi__desc">{{
          card.comparison ? card.description : "今日累计"
        }}</span>
        <span
          v-if="
            card.comparison && card.delta != null && card.previousValue != null
          "
          class="kpi__foot"
          :title="
            '昨日同期 ' + formatNumber(card.previousValue) + (card.unit || '')
          "
        >
          <span class="kpi__desc">{{ card.comparison }}</span>
          <span class="kpi__delta" :class="deltaTone(card)">
            <IconifyIconOnline
              :icon="trendIcon[card.trend] ?? trendIcon.flat"
            />
            {{ formatDelta(card) }}
          </span>
        </span>
        <span v-else-if="card.comparison" class="kpi__desc">{{
          card.value == null ? "暂无可比数据" : "昨日同期暂无数据"
        }}</span>
      </component>
      <p v-if="!loading && !cards.length" class="kpis__state">暂无指标数据</p>
    </template>
  </section>
</template>

<style scoped lang="scss">
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  min-height: 92px;
  overflow: hidden;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-md);
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: var(--ra-space-sm) var(--ra-space-md);
  font: inherit;
  color: inherit;
  text-align: left;
  background: transparent;
  border: 0;
  box-shadow: -1px 0 0 var(--el-border-color-lighter);
  transition: background-color 0.15s;

  &.is-clickable {
    cursor: pointer;

    &:hover {
      background: var(--el-fill-color-light);

      .kpi__go {
        opacity: 1;
      }
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }
  }
}

.kpi__label {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--ra-space-2xs);
  align-items: center;
  min-width: 0;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.kpi__swatch {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.kpi__go {
  margin-left: auto;
  opacity: 0.7;
  transition: opacity 0.15s;
}

.kpi__value {
  font-size: var(--ra-font-2xl);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
  color: var(--el-text-color-primary);

  small {
    margin-left: 2px;
    font-size: var(--ra-font-xs);
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }
}

.kpi__foot {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-2xs);
  align-items: center;
  font-size: var(--ra-font-xs);
}

.kpi__delta {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  font-weight: 500;
  font-variant-numeric: tabular-nums;

  &.is-flat {
    color: var(--el-text-color-secondary);
  }

  &.is-good {
    color: var(--el-color-success);
  }

  &.is-bad {
    color: var(--el-color-danger);
  }
}

.kpi__desc {
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.kpis__state {
  display: flex;
  grid-column: 1 / -1;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: var(--ra-space-lg);
  margin: 0;
  font-size: var(--ra-font-sm);
  color: var(--el-text-color-secondary);
}

@media (width <= 640px) {
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .kpi__foot {
    flex-direction: column;
    gap: 0;
    align-items: flex-start;
  }

  .kpi {
    padding: var(--ra-space-sm);
  }
}
</style>
