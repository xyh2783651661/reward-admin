<script setup lang="ts">
import type { EChartsOption } from "echarts";
import type { EChartsType } from "echarts/core";
import { useResizeObserver } from "@vueuse/core";
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import echarts from "@/plugins/echarts";
import { getRewardDatavizTokens } from "@/style/generated/reward-tokens";
import type { WorkbenchTrendData, WorkbenchTrendRange } from "@/api/workbench";
import PanelCard from "@/components/PanelCard/index.vue";

const props = defineProps<{
  data: WorkbenchTrendData;
  range: WorkbenchTrendRange;
  loading: boolean;
  error: string;
}>();

const emit = defineEmits<{
  "update:range": [value: WorkbenchTrendRange];
  retry: [];
}>();

type SeriesKey = "rewardIssued" | "aiCallCount" | "taskExecutions";

interface SeriesMeta {
  key: SeriesKey;
  label: string;
  unit: string;
  cssColor: string;
}

/**
 * 三个指标量级差异很大（AI 调用通常是奖励记录的数十倍），
 * 放在同一 Y 轴会把小量级指标压成一条直线，因此拆成共享时间轴的分面小图。
 */
const SERIES: SeriesMeta[] = [
  {
    key: "rewardIssued",
    label: "奖励记录",
    unit: "条",
    cssColor: "--el-color-primary"
  },
  {
    key: "aiCallCount",
    label: "AI 调用",
    unit: "次",
    cssColor: "--el-color-success"
  },
  {
    key: "taskExecutions",
    label: "任务执行",
    unit: "次",
    cssColor: "--el-color-warning"
  }
];

const CHART_GROUP = "workbench-trend";

const chartEls = ref<(HTMLElement | null)[]>([]);
const charts: (EChartsType | null)[] = [];
let themeObserver: MutationObserver | null = null;

const categories = computed(() => props.data.categories ?? []);
const hasData = computed(() => categories.value.length > 0);
const isEmpty = computed(
  () => !props.loading && !props.error && !hasData.value
);
const rangeDays = computed(() => (props.range === "30d" ? 30 : 7));

const rangeModel = computed({
  get: () => props.range,
  set: value => emit("update:range", value === "30d" ? "30d" : "7d")
});

function toNumbers(values?: number[]) {
  return (values ?? []).map(value => {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  });
}

function formatNumber(value: number, digits = 0) {
  return value.toLocaleString("zh-CN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0
  });
}

const failRates = computed(() => toNumbers(props.data.aiFailRate));
const hasFailRate = computed(() => failRates.value.length > 0);

const rows = computed(() =>
  SERIES.map(meta => {
    const values = toNumbers(props.data[meta.key]);
    const total = values.reduce((sum, value) => sum + value, 0);
    const peak = values.reduce(
      (best, value, index) => (value > best.value ? { value, index } : best),
      { value: Number.NEGATIVE_INFINITY, index: -1 }
    );
    return {
      ...meta,
      values,
      total,
      average: values.length ? total / values.length : 0,
      peakValue: peak.index >= 0 ? peak.value : 0,
      peakLabel: peak.index >= 0 ? (categories.value[peak.index] ?? "") : ""
    };
  })
);

/** 按调用量加权的区间失败率，避免低调用量日期的偶发失败把均值拉高。 */
const aiFailSummary = computed(() => {
  if (!hasFailRate.value) return null;
  const calls = toNumbers(props.data.aiCallCount);
  let weighted = 0;
  let totalCalls = 0;
  let worst = { value: Number.NEGATIVE_INFINITY, index: -1 };
  failRates.value.forEach((rate, index) => {
    const count = calls[index] ?? 0;
    weighted += rate * count;
    totalCalls += count;
    if (count > 0 && rate > worst.value) worst = { value: rate, index };
  });
  if (!totalCalls) return null;
  return {
    rate: weighted / totalCalls,
    worstRate: worst.index >= 0 ? worst.value : 0,
    worstLabel: worst.index >= 0 ? (categories.value[worst.index] ?? "") : ""
  };
});

function readCssVar(name: string, fallback: string) {
  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    fallback
  );
}

function buildOption(index: number): EChartsOption {
  const row = rows.value[index];
  const isLast = index === rows.value.length - 1;
  const isDark = document.documentElement.classList.contains("dark");
  const dv = getRewardDatavizTokens(isDark);
  const text = readCssVar("--el-text-color-secondary", dv.axisLabel);
  const grid = readCssVar("--el-border-color-lighter", dv.splitLine);
  const color = readCssVar(row.cssColor, dv.series1);
  const danger = readCssVar("--el-color-danger", dv.regression);
  const tooltipBg = readCssVar("--el-bg-color-overlay", dv.tooltipBg);
  const tooltipText = readCssVar("--el-text-color-primary", dv.tooltipText);
  const tooltipBorder = readCssVar("--el-border-color", dv.tooltipBorder);
  const showFailRate = row.key === "aiCallCount" && hasFailRate.value;

  const series: EChartsOption["series"] = [
    {
      name: row.label,
      type: "bar",
      barMaxWidth: rangeDays.value === 7 ? 18 : 8,
      itemStyle: { color, borderRadius: [2, 2, 0, 0] },
      emphasis: { itemStyle: { color } },
      data: row.values
    }
  ];
  if (showFailRate) {
    series.push({
      name: "AI 失败率",
      type: "line",
      yAxisIndex: 1,
      symbol: "circle",
      symbolSize: 4,
      showSymbol: rangeDays.value === 7,
      lineStyle: { width: 1.5, color: danger },
      itemStyle: { color: danger },
      data: failRates.value
    });
  }

  return {
    animationDuration: 300,
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      backgroundColor: tooltipBg,
      borderColor: tooltipBorder,
      borderWidth: 1,
      padding: [6, 10],
      textStyle: { color: tooltipText, fontSize: 12 },
      valueFormatter: value =>
        typeof value === "number" ? formatNumber(value, 1) : String(value)
    },
    grid: {
      top: 6,
      left: 0,
      right: showFailRate ? 36 : 4,
      bottom: isLast ? 20 : 4,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel"
    },
    xAxis: {
      type: "category",
      data: categories.value,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: grid } },
      axisLabel: { show: isLast, color: text, fontSize: 11, hideOverlap: true }
    },
    yAxis: [
      {
        type: "value",
        splitNumber: 2,
        axisLabel: { color: text, fontSize: 11 },
        splitLine: { lineStyle: { color: grid, type: "dashed" } }
      },
      ...(showFailRate
        ? [
            {
              type: "value" as const,
              min: 0,
              splitNumber: 2,
              axisLabel: { color: danger, fontSize: 11, formatter: "{value}%" },
              splitLine: { show: false }
            }
          ]
        : [])
    ],
    series
  };
}

async function render() {
  await nextTick();
  if (!hasData.value) return;
  rows.value.forEach((_, index) => {
    const el = chartEls.value[index];
    if (!el) return;
    let chart = charts[index];
    if (!chart) {
      chart = echarts.init(el);
      chart.group = CHART_GROUP;
      charts[index] = chart;
    }
    chart.setOption(buildOption(index), true);
    chart.resize();
  });
  echarts.connect(CHART_GROUP);
}

function resizeAll() {
  charts.forEach(chart => chart?.resize());
}

function setChartEl(index: number, el: unknown) {
  chartEls.value[index] = (el as HTMLElement | null) ?? null;
}

watch(
  () => props.data,
  () => void render(),
  { deep: true }
);

const bodyRef = ref<HTMLElement | null>(null);
useResizeObserver(bodyRef, resizeAll);

onMounted(() => {
  themeObserver = new MutationObserver(() => void render());
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme", "style"]
  });
  void render();
});
onActivated(() => void render());
onBeforeUnmount(() => {
  themeObserver?.disconnect();
  echarts.disconnect(CHART_GROUP);
  charts.forEach(chart => chart?.dispose());
  charts.length = 0;
});
</script>

<template>
  <PanelCard
    title="运行趋势"
    :description="`近 ${rangeDays} 天 · 按日统计 · 各指标独立刻度`"
    :loading="loading"
    :error="error"
    :empty="isEmpty"
    empty-text="所选周期内暂无趋势数据"
    empty-icon="ri:bar-chart-2-line"
    :min-height="300"
    @retry="emit('retry')"
  >
    <template #extra>
      <el-radio-group
        v-model="rangeModel"
        size="small"
        aria-label="趋势时间范围"
      >
        <el-radio-button value="7d">7 天</el-radio-button>
        <el-radio-button value="30d">30 天</el-radio-button>
      </el-radio-group>
    </template>

    <div ref="bodyRef" class="trend">
      <section
        v-for="(row, index) in rows"
        :key="row.key"
        class="trend__row"
        :aria-label="`${row.label}趋势`"
      >
        <div class="trend__stats">
          <span class="trend__label">
            <i
              class="trend__swatch"
              :style="{ background: `var(${row.cssColor})` }"
            />
            {{ row.label }}
          </span>
          <strong class="trend__total">
            {{ formatNumber(row.total) }}
            <small>{{ row.unit }}</small>
          </strong>
          <dl class="trend__meta">
            <div>
              <dt>日均</dt>
              <dd>{{ formatNumber(row.average, 1) }}</dd>
            </div>
            <div v-if="row.peakLabel">
              <dt>峰值</dt>
              <dd>{{ formatNumber(row.peakValue) }} · {{ row.peakLabel }}</dd>
            </div>
            <div v-if="row.key === 'aiCallCount' && aiFailSummary">
              <dt>失败率</dt>
              <dd
                :class="{
                  'is-danger': aiFailSummary.rate >= 5,
                  'is-warning':
                    aiFailSummary.rate >= 1 && aiFailSummary.rate < 5
                }"
              >
                {{ formatNumber(aiFailSummary.rate, 2) }}%
                <span v-if="aiFailSummary.worstLabel" class="trend__hint">
                  最高 {{ formatNumber(aiFailSummary.worstRate, 1) }}% ·
                  {{ aiFailSummary.worstLabel }}
                </span>
              </dd>
            </div>
          </dl>
        </div>
        <div
          :ref="el => setChartEl(index, el)"
          class="trend__chart"
          :class="{ 'is-last': index === rows.length - 1 }"
          role="img"
          :aria-label="`${row.label}近 ${rangeDays} 天合计 ${formatNumber(row.total)} ${row.unit}`"
        />
      </section>
    </div>
  </PanelCard>
</template>

<style scoped lang="scss">
.trend {
  display: flex;
  flex-direction: column;
}

.trend__row {
  display: grid;
  grid-template-columns: 196px minmax(0, 1fr);
  gap: var(--ra-space-md);
  align-items: stretch;
  padding: var(--ra-space-sm) 0;
  border-bottom: 1px solid var(--el-border-color-extra-light);

  &:first-child {
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }
}

.trend__stats {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.trend__label {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.trend__swatch {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.trend__total {
  font-size: var(--ra-font-xl);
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

.trend__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 2px 0 0;
  font-size: var(--ra-font-xs);

  div {
    display: flex;
    gap: 6px;
    min-width: 0;
  }

  dt {
    flex: 0 0 auto;
    color: var(--el-text-color-placeholder);
  }

  dd {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-regular);
    white-space: nowrap;

    &.is-warning {
      color: var(--el-color-warning);
    }

    &.is-danger {
      color: var(--el-color-danger);
    }
  }
}

.trend__hint {
  margin-left: 4px;
  color: var(--el-text-color-secondary);
}

.trend__chart {
  width: 100%;
  height: 76px;

  &.is-last {
    height: 92px;
  }
}

@media (width <= 640px) {
  .trend__row {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ra-space-xs);
  }
}
</style>
