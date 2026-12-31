<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount } from "vue";
import { useResizeObserver } from "@vueuse/core";
import { getStatsTrend } from "@/api/ai-provider-health";
import { getGeoProviderStatsTrend } from "@/api/geo-provider-health";
import { getImageProviderStatsTrend } from "@/api/image-provider-health";
import { resultData, getErrorMessage } from "@/utils/error";
import {
  asTrend,
  summarize,
  poolLabel,
  sourceId,
  type Board,
  type Trend,
  type RecordFilter
} from "./trends";
const props = defineProps<{ board: Board; active: boolean }>();
const emit = defineEmits<{ records: [filter: RecordFilter] }>();
const apis = {
  ai: getStatsTrend,
  geo: getGeoProviderStatsTrend,
  image: getImageProviderStatsTrend
};
const data = shallowRef<Trend>({ dates: [], items: [] });
const days = ref(7),
  source = ref(""),
  date = ref(""),
  error = ref(""),
  loading = ref(false),
  updated = ref("");
const chart = computed(() => summarize(data.value, source.value, date.value));
function barHeight(count: number) {
  return count ? "max(2px, " + (100 * count) / chart.value.peak + "%)" : "0px";
}
const summary = computed(() => chart.value.summary);
const sources = computed(() =>
  data.value.items.map(row => ({
    id: sourceId(row),
    label: row.poolName
      ? poolLabel(row.poolName) + " / " + row.provider
      : row.provider
  }))
);
const plot = ref<HTMLElement>();
useResizeObserver(plot, () => {
  const node = plot.value;
  if (!node?.clientWidth) return;
  const focus = node.querySelector<HTMLElement>('[aria-pressed="true"]');
  node.scrollLeft = focus
    ? focus.offsetLeft + (focus.offsetWidth - node.clientWidth) / 2
    : node.scrollWidth;
});
let seq = 0;
async function refresh() {
  const id = ++seq,
    windowDays = days.value;
  loading.value = true;
  error.value = "";
  try {
    const value = asTrend(
      resultData(await apis[props.board]<Trend>({ days: windowDays })),
      windowDays
    );
    if (id !== seq) return;
    data.value = value;
    if (!value.dates.includes(date.value)) date.value = "";
    if (!sources.value.some(i => i.id === source.value)) source.value = "";
    updated.value = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  } catch (e) {
    if (id === seq) error.value = getErrorMessage(e, "趋势加载失败");
  } finally {
    if (id === seq) loading.value = false;
  }
}
watch(
  [days, () => props.active],
  ([, active]) => {
    if (active) void refresh();
    else ++seq;
  },
  { immediate: true }
);
onBeforeUnmount(() => ++seq);
function inspect(
  row: { provider: string; poolName?: string },
  status: RecordFilter["status"]
) {
  emit("records", {
    provider: row.provider,
    poolName: row.poolName,
    status,
    createdTime: chart.value.range
  });
}
function detail(day: (typeof chart.value.daily)[number]) {
  return [
    day.date,
    "成功 " + day.success,
    "失败 " + day.failed,
    "无结果 " + day.empty,
    day.average === null ? "无耗时样本" : "平均 " + day.average + " ms"
  ].join(" · ");
}
const rate = (value: number | null) => (value === null ? "—" : value + "%");
const millis = (value: number | null) =>
  value === null ? "—" : value.toLocaleString() + " ms";
</script>

<template>
  <section class="trends" aria-label="调用趋势">
    <div class="tools">
      <el-radio-group v-model="days" aria-label="统计天数" @change="date = ''">
        <el-radio-button v-for="d in [7, 14, 30]" :key="d" :value="d"
          >近 {{ d }} 天</el-radio-button
        >
      </el-radio-group>
      <el-select
        v-model="source"
        class="source-picker"
        clearable
        filterable
        placeholder="全部来源"
        aria-label="筛选来源"
      >
        <el-option
          v-for="s in sources"
          :key="s.id"
          :value="s.id"
          :label="s.label"
        />
      </el-select>
      <span v-if="updated && !loading && !error" class="stamp"
        >{{ updated }} 更新</span
      >
      <el-button :loading="loading" @click="refresh">刷新趋势</el-button>
    </div>
    <el-alert
      v-if="error"
      :title="error"
      :closable="false"
      type="error"
      show-icon
      ><el-button link type="primary" @click="refresh"
        >重试</el-button
      ></el-alert
    >
    <el-skeleton v-else-if="loading" :rows="6" animated />
    <el-empty
      v-else-if="!data.items.length"
      description="所选时段没有检测记录"
    />
    <template v-else>
      <div class="legend">
        <strong>每日检测次数</strong><span class="ok">成功</span
        ><span class="missing">无结果</span><span class="bad">失败</span>
        <small>点击日期查看当天明细，横向滑动查看更早日期</small>
      </div>
      <div ref="plot" class="plot">
        <el-tooltip
          v-for="day in chart.daily"
          :key="day.date"
          :content="detail(day)"
          placement="top"
          :show-after="100"
        >
          <button
            type="button"
            class="day"
            :aria-pressed="date === day.date"
            :aria-label="detail(day)"
            @click="date = date === day.date ? '' : day.date"
          >
            <b class="count">{{
              day.total ? day.total.toLocaleString() : "—"
            }}</b>
            <span class="stack">
              <i class="bad" :style="{ height: barHeight(day.failed) }" />
              <i class="missing" :style="{ height: barHeight(day.empty) }" />
              <i class="ok" :style="{ height: barHeight(day.success) }" />
            </span>
            <span>{{ day.date.slice(5).replace("-", "/") }}</span>
          </button>
        </el-tooltip>
      </div>
      <div class="heading">
        <strong>{{
          date || data.dates[0] + " 至 " + data.dates.at(-1)
        }}</strong>
        <el-button v-if="date" link type="primary" @click="date = ''"
          >查看整个时段</el-button
        >
      </div>
      <dl>
        <div>
          <dt>检测次数</dt>
          <dd>{{ summary.total.toLocaleString() }}</dd>
        </div>
        <div>
          <dt>失败次数</dt>
          <dd :class="{ danger: summary.failed }">
            {{ summary.failed.toLocaleString() }}
          </dd>
        </div>
        <div>
          <dt>无结果</dt>
          <dd>{{ summary.empty.toLocaleString() }}</dd>
        </div>
        <div>
          <dt>失败率</dt>
          <dd>{{ rate(summary.rate) }}</dd>
        </div>
        <div>
          <dt>平均耗时</dt>
          <dd>{{ millis(summary.average) }}</dd>
        </div>
      </dl>
      <small
        >失败率按失败次数除以成功与失败次数之和计算。无结果单列，平均耗时仅计入有耗时的样本。</small
      >
      <el-table
        :data="chart.rows"
        row-key="key"
        empty-text="当日没有检测记录，可切换日期"
        :max-height="480"
      >
        <el-table-column
          prop="provider"
          label="来源"
          min-width="150"
          show-overflow-tooltip
        />
        <el-table-column v-if="board === 'geo'" label="服务池" min-width="120"
          ><template #default="{ row }">{{
            poolLabel(row.poolName)
          }}</template></el-table-column
        >
        <el-table-column
          prop="success"
          label="成功"
          align="right"
          sortable
          width="98"
        />
        <el-table-column
          prop="failed"
          label="失败"
          align="right"
          sortable
          width="98"
        >
          <template #default="{ row }"
            ><el-button
              v-if="row.failed"
              link
              type="danger"
              :aria-label="'查看 ' + row.provider + ' 的失败流水'"
              @click="inspect(row, 'FAIL')"
              >{{ row.failed }} 次</el-button
            ><span v-else>0</span></template
          >
        </el-table-column>
        <el-table-column
          prop="empty"
          label="无结果"
          align="right"
          sortable
          width="110"
        >
          <template #default="{ row }"
            ><el-button
              v-if="row.empty"
              link
              type="warning"
              :aria-label="'查看 ' + row.provider + ' 的无结果流水'"
              @click="inspect(row, 'NO_RESULT')"
              >{{ row.empty }} 次</el-button
            ><span v-else>0</span></template
          >
        </el-table-column>
        <el-table-column
          prop="rate"
          label="失败率"
          align="right"
          sortable
          width="118"
          ><template #default="{ row }">{{
            rate(row.rate)
          }}</template></el-table-column
        >
        <el-table-column
          prop="average"
          label="平均耗时"
          align="right"
          sortable
          width="140"
          ><template #default="{ row }">{{
            millis(row.average)
          }}</template></el-table-column
        >
        <el-table-column label="操作" fixed="right" width="96" align="center"
          ><template #default="{ row }"
            ><el-button link type="primary" @click="inspect(row, '')"
              >查看流水</el-button
            ></template
          ></el-table-column
        >
      </el-table>
    </template>
  </section>
</template>
<style scoped>
.trends {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}

.tools,
.legend,
.heading {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.source-picker {
  width: min(260px, 100%);
}

.stamp {
  margin-left: auto;
}

small,
.stamp,
dt,
.legend span {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.legend span::before {
  display: inline-block;
  width: 9px;
  height: 9px;
  margin-right: 5px;
  content: "";
  background: var(--tone);
  border-radius: 2px;
}

.plot {
  position: relative;
  display: flex;
  gap: 3px;
  padding: 3px;
  overflow-x: auto;
}

.day {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  min-width: 39px;
  padding: 6px 2px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: var(--el-fill-color-extra-light);
  border: 1px solid transparent;
  border-radius: 6px;
}

.day:hover,
.day[aria-pressed="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
}

.count {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
}

.stack {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  width: 62%;
  max-width: 52px;
  height: 126px;
  margin: 4px 0 6px;
  overflow: hidden;
}

.stack i {
  background: var(--tone);
}

.bad {
  --tone: var(--el-color-danger);
}

.ok {
  --tone: var(--el-color-success);
}

.missing {
  --tone: var(--el-color-warning);
}

dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(127px, 1fr));
  gap: 14px;
  padding: 16px;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}

dd {
  margin: 4px 0 0;
  font-size: 20px;
  font-weight: 600;
}

.danger {
  color: var(--el-color-danger);
}

@media (width<=600px) {
  .tools > * {
    margin: 0;
  }

  .tools {
    gap: 8px;
  }

  .source-picker {
    width: 100%;
  }

  dl {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
