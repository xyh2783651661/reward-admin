<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { StatsMeta } from "@/api/analytics";
import Sparkline from "./Sparkline.vue";
import { downloadCsv } from "../utils/csv";
import { MIN_SAMPLE_DEFAULT } from "../utils/findings";
import { failRateTone, formatNumber, formatPercent } from "../utils/format";
import {
  rankFailures,
  type FailureOrder,
  type ModuleRow
} from "../utils/overview";
import { ratioPercent, sum, type HalfComparison } from "../utils/series";

const props = defineProps<{
  rows: ModuleRow[];
  selected: ModuleRow;
  trend?: {
    label: string;
    values: Array<number | null>;
    comparison: HalfComparison | null;
  };
  range: number;
  meta: StatsMeta | null;
  loading: boolean;
  openTopic?: () => void;
  explore?: (order: FailureOrder, minSample: number) => void;
}>();
defineEmits<{ select: [key: ModuleRow["key"]] }>();

const order = ref<FailureOrder>("count");
const hideSmall = ref(false);
const expanded = ref(false);
watch(
  () => props.selected.key,
  () => {
    expanded.value = false;
    hideSmall.value = false;
    order.value = "count";
  }
);
const hasSamples = computed(() => props.selected.key !== "mail");
const groups = computed(() =>
  rankFailures(props.selected, order.value).filter(
    g => !hideSmall.value || g.total === null || g.total >= MIN_SAMPLE_DEFAULT
  )
);
const shown = computed(() =>
  expanded.value ? groups.value : groups.value.slice(0, 5)
);
const coverage = computed(() =>
  ratioPercent(
    sum(shown.value.map(g => g.failed)),
    props.selected.groupFailures
  )
);
const failureUnit = computed(() =>
  props.selected.key === "publish" ? "上传失败" : "失败"
);

function exportGroups() {
  const { selected, meta, range } = props;
  downloadCsv(`failures-${selected.key}-${range}d.csv`, [
    [
      "模块",
      "周期天数",
      "起始日期",
      "结束日期",
      selected.dimension,
      "样本量",
      failureUnit.value + "次数",
      "组内失败率(%)",
      "全部" + failureUnit.value + "次数",
      "占全部失败(%)"
    ],
    ...groups.value.map(g => [
      selected.label,
      range,
      meta?.startDate,
      meta?.endDate,
      g.name,
      g.total,
      g.failed,
      g.rate?.toFixed(2),
      selected.groupFailures,
      g.share?.toFixed(2)
    ])
  ]);
}
</script>

<template>
  <section class="diagnostics" aria-label="失败分析">
    <div class="panes">
      <div class="modules">
        <header>
          <h2>失败分析</h2>
          <span>选择模块查看失败来源</span>
        </header>
        <div class="summary captions" aria-hidden="true">
          <span>模块</span><span class="spark">数量趋势</span><span>总量</span
          ><span>失败数</span><span>失败率</span>
        </div>
        <button
          v-for="row in rows"
          :key="row.key"
          class="summary module"
          type="button"
          :disabled="!row.loaded"
          :aria-pressed="selected.key === row.key"
          @click="$emit('select', row.key)"
        >
          <strong>{{ row.label }}</strong>
          <span
            class="spark"
            :title="
              row.key === 'publish'
                ? '每日已发布和失败的内容包合计'
                : row.label + '数量趋势'
            "
          >
            <Sparkline
              :width="70"
              :height="24"
              :values="row.volumeSeries"
              :label="row.label + '数量趋势'"
            />
          </span>
          <span v-if="row.loaded"
            >{{ formatNumber(row.volume)
            }}<small>{{ row.volumeUnit }}</small></span
          >
          <small v-else>{{ loading ? "加载中" : "不可用" }}</small>
          <span>{{ formatNumber(row.failCount) }}</span>
          <b
            :class="
              (row.volume ?? 0) >= MIN_SAMPLE_DEFAULT
                ? failRateTone(row.failRate)
                : ''
            "
            >{{ formatPercent(row.failRate, 2) }}</b
          >
        </button>
        <div v-if="trend && trend.values.length > 1" class="trend">
          <span>{{ selected.label }} · {{ trend.label }}走势</span>
          <Sparkline
            :values="trend.values"
            :label="selected.label + trend.label + '走势'"
          />
          <span v-if="trend.comparison"
            >前后半段 {{ formatPercent(trend.comparison.first) }} →
            {{ formatPercent(trend.comparison.second) }}</span
          >
        </div>
      </div>
      <div class="detail" aria-live="polite">
        <header>
          <h3>{{ selected.label }} · {{ selected.dimension }}</h3>
          <div>
            <el-button
              size="small"
              :disabled="loading || !groups.length"
              @click="exportGroups"
              >导出 {{ groups.length }} 项</el-button
            >
            <el-button
              v-if="explore"
              size="small"
              @click="explore(order, hideSmall ? MIN_SAMPLE_DEFAULT : 1)"
              >数据探索</el-button
            >
            <el-button
              v-if="openTopic"
              type="primary"
              size="small"
              plain
              @click="openTopic()"
              >查看专题</el-button
            >
          </div>
        </header>
        <p>{{ selected.note }}</p>
        <div v-if="hasSamples && selected.groupFailures" class="controls">
          <el-radio-group v-model="order" aria-label="排序方式" size="small">
            <el-radio-button value="count">按失败次数</el-radio-button>
            <el-radio-button value="rate">按失败率</el-radio-button>
          </el-radio-group>
          <el-checkbox v-model="hideSmall" size="small"
            >样本 ≥ {{ MIN_SAMPLE_DEFAULT }}</el-checkbox
          >
        </div>
        <template v-if="shown.length">
          <div class="group captions" :class="{ reasons: !hasSamples }">
            <span>{{ selected.dimension }}</span>
            <span>{{ hasSamples ? "失败 / 总量" : "失败数" }}</span>
            <span v-if="hasSamples">组内失败率</span>
            <span>占全部失败</span>
          </div>
          <div
            v-for="(g, i) in shown"
            :key="i"
            class="group item"
            :class="{ reasons: !hasSamples }"
          >
            <span class="name" :title="g.name">{{ g.name }}</span>
            <span
              >{{ formatNumber(g.failed)
              }}<small v-if="hasSamples">
                / {{ formatNumber(g.total) }}</small
              ></span
            >
            <span v-if="hasSamples">{{ formatPercent(g.rate, 2) }}</span>
            <span class="share"
              >{{ formatPercent(g.share)
              }}<i :style="{ width: Math.min(100, g.share ?? 0) + '%' }"
            /></span>
          </div>
          <footer>
            <span
              >以上 {{ shown.length }} 项占全部{{ failureUnit }}
              {{ formatPercent(coverage) }}（共
              {{ formatNumber(selected.groupFailures) }} 次）</span
            >
            <el-button
              v-if="groups.length > 5"
              link
              type="primary"
              size="small"
              @click="expanded = !expanded"
              >{{
                expanded ? "收起" : "查看全部 " + groups.length + " 项"
              }}</el-button
            >
          </footer>
        </template>
        <p v-else-if="hideSmall" class="empty">没有符合样本量要求的分组</p>
        <p v-else-if="selected.groupFailures" class="empty">
          该周期有失败记录，接口未返回对应分组
        </p>
        <p v-else class="empty">
          {{
            selected.volume || selected.key === "publish"
              ? "本周期未记录" + failureUnit
              : "本周期暂无数据"
          }}
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.diagnostics {
  container-type: inline-size;
  font-size: var(--ra-font-sm);
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-regular);
}

.panes {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--ra-space-lg);
  padding-top: var(--ra-space-lg);
  border-top: 1px solid var(--el-border-color-lighter);
}

header,
footer,
.controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-xs);
  align-items: center;
  justify-content: space-between;
}

header {
  min-height: 28px;
}

h2,
h3 {
  margin: 0;
  font-size: var(--ra-font-md);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

header > span,
small,
p,
footer,
.captions {
  font-size: var(--ra-font-xs);
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

p {
  margin: 6px 0;
}

.trend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-xs);
  align-items: center;
  padding: 0 12px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-regular);
}

.summary,
.group {
  display: grid;
  gap: var(--ra-space-xs);
  align-items: center;
  width: 100%;
  text-align: right;

  > :first-child {
    text-align: left;
  }
}

.summary {
  grid-template-columns:
    minmax(76px, 1fr) 70px minmax(90px, 1.2fr) minmax(60px, 1fr)
    minmax(68px, 1fr);
  padding: 0 12px;
}

.captions {
  min-height: 36px;
}

.spark {
  display: flex;
  justify-content: center;
}

.module {
  min-height: 52px;
  margin-bottom: 2px;
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: var(--ra-radius-md);

  small {
    display: block;
  }

  &:disabled {
    cursor: default;
    opacity: 0.7;
  }

  &:enabled:hover {
    background: var(--el-fill-color-light);
  }

  &[aria-pressed="true"] {
    background: var(--el-color-primary-light-9);
    box-shadow: inset 3px 0 var(--el-color-primary);

    strong {
      color: var(--el-color-primary);
    }
  }

  .negative {
    color: var(--el-color-danger);
  }

  .warning {
    color: var(--el-color-warning-dark-2);
  }
}

.detail {
  min-width: 0;
  padding-left: var(--ra-space-lg);
  border-left: 1px solid var(--el-border-color-lighter);
}

.group {
  grid-template-columns: minmax(0, 1fr) minmax(108px, auto) 76px 76px;

  &.reasons {
    grid-template-columns: minmax(0, 1fr) 70px 80px;
  }
}

.item {
  min-height: 34px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.share {
  position: relative;
  padding-bottom: 3px;

  i {
    position: absolute;
    bottom: 0;
    left: 0;
    height: 3px;
    background: var(--el-color-primary-light-3);
    border-radius: var(--ra-radius-pill);
  }
}

footer {
  margin-top: var(--ra-space-xs);
}

.empty {
  padding: var(--ra-space-xl) 0;
  text-align: center;
}

@container (width < 960px) {
  .panes {
    grid-template-columns: minmax(0, 1fr);
  }

  .detail {
    padding: var(--ra-space-md) 0 0;
    border-top: 1px solid var(--el-border-color-lighter);
    border-left: 0;
  }
}

@container (width < 490px) {
  .summary {
    grid-template-columns: 1fr 1.2fr 0.9fr 1fr;
    gap: 4px;
    padding: 0 6px;
    font-size: var(--ra-font-xs);
    overflow-wrap: anywhere;
  }

  .spark {
    display: none;
  }

  .group {
    grid-template-columns: 1.3fr 1fr 1fr;
    font-size: var(--ra-font-xs);

    > :first-child {
      grid-column: 1/-1;
    }

    > :nth-child(2) {
      text-align: left;
    }

    &.captions > :first-child {
      display: none;
    }

    &.reasons {
      grid-template-columns: 1fr 1fr;
    }
  }

  .item {
    padding: 6px 0;
  }

  .name {
    overflow-wrap: anywhere;
    white-space: normal;
  }
}
</style>
