<script setup lang="ts">
import { computed, onMounted, ref, onActivated, onDeactivated } from "vue";
import { useEventBus } from "@vueuse/core";
import {
  alertDashboard,
  getSysNoticePage,
  type AlertDashboard
} from "@/api/notice";
import { getErrorMessage, resultData } from "@/utils/error";
import { hasPerms } from "@/utils/auth";
import type { FormItemProps } from "@/views/notice/sysNotice/utils/types";
import { alertStates, alertMeta } from "@/views/notice/sysNotice/utils/records";
import { sourceName, sources } from "@/views/notice/sysNotice/utils/business";
import NoticeDetails from "@/views/notice/sysNotice/NoticeDetails.vue";
import NoticeRecords from "@/views/notice/sysNotice/NoticeRecords.vue";
import { elapsed, queueFilter, queueQuery } from "../followUp";

const dashboard = ref<AlertDashboard>();
const summaryError = ref("");
const loading = ref(false);
const busy = ref(false);
const error = ref("");
const visible = ref(false);
const filter = ref(queueFilter());
const applied = ref(queueFilter());
const page = ref(1);
const total = ref(0);
const rows = ref<FormItemProps[]>([]);
const detail = ref<InstanceType<typeof NoticeDetails>>();
const records = ref<InstanceType<typeof NoticeRecords>>();
const updates = useEventBus("notice-alert-changed");
const emit = defineEmits<{ changed: [] }>();
const canViewRecords = computed(() =>
  ["add", "edit", "publish", "withdraw", "delete"].some(key =>
    hasPerms("notice:sysNotice:" + key)
  )
);
const availableSources = sources.filter(s => s.value !== "MANUAL");
const states = [
  { key: "OPEN", label: "全部待办" },
  { key: "OVERDUE", label: "已超时" },
  ...alertStates,
  { key: "ALL", label: "全部记录" }
];
const metrics = computed(() => [
  {
    key: "PENDING",
    label: "待处理",
    count: dashboard.value?.pending,
    tone: "danger"
  },
  {
    key: "PROCESSING",
    label: "处理中",
    count: dashboard.value?.processing,
    tone: "primary"
  },
  {
    key: "OVERDUE",
    label: "已超时",
    count: dashboard.value?.overdue,
    tone: "warning"
  }
]);
const stamp = (s?: string) => s?.replace("T", " ").slice(0, 16) || "—";
let summarySeq = 0;
let listSeq = 0;

async function loadSummary() {
  const id = ++summarySeq;
  loading.value = true;
  try {
    const result = resultData(await alertDashboard());
    if (
      !result ||
      result.pending == null ||
      result.processing == null ||
      result.overdue == null
    )
      throw new Error("告警统计不完整");
    if (id !== summarySeq) return;
    dashboard.value = result;
    summaryError.value = "";
  } catch (e) {
    if (id !== summarySeq) return;
    dashboard.value = undefined;
    summaryError.value = getErrorMessage(e, "告警统计暂不可用");
  } finally {
    if (id === summarySeq) loading.value = false;
  }
}
async function loadPage(current = page.value) {
  const id = ++listSeq;
  busy.value = true;
  error.value = "";
  page.value = current;
  rows.value = [];
  try {
    const data = resultData(
      await getSysNoticePage<FormItemProps>(queueQuery(applied.value, current))
    );
    if (id !== listSeq || !visible.value) return;
    if (!Array.isArray(data?.records) || data.total == null)
      throw new Error("告警列表不完整");
    total.value = Number(data.total);
    const last = Math.max(1, Math.ceil(total.value / 10));
    if (current > last) return await loadPage(last);
    rows.value = data.records;
  } catch (e) {
    if (id !== listSeq) return;
    total.value = 0;
    error.value = getErrorMessage(e, "告警加载失败");
  } finally {
    if (id === listSeq) busy.value = false;
  }
}
function search() {
  applied.value = { ...filter.value };
  total.value = 0;
  void loadPage(1);
}
function open(state = "OPEN") {
  filter.value = queueFilter(state);
  visible.value = true;
  search();
}
function close() {
  ++listSeq;
  rows.value = [];
  busy.value = false;
}
function refresh() {
  void loadSummary();
  if (visible.value) void loadPage();
}
function timedOut(row: FormItemProps) {
  return (
    row.openSeconds != null &&
    dashboard.value != null &&
    row.openSeconds >= dashboard.value.overdueHours * 3600
  );
}
updates.on(() => {
  refresh();
  emit("changed");
});
let inactive = false;
onMounted(loadSummary);
onDeactivated(() => {
  inactive = true;
  visible.value = false;
});
onActivated(() => {
  if (inactive) refresh();
  inactive = false;
});
defineExpose({ refresh });
</script>
<template>
  <section class="follow-up" aria-label="告警待办">
    <div class="lead">
      <h2>告警待办</h2>
      <small v-if="dashboard"
        >发布满 {{ dashboard.overdueHours }} 小时仍未结束计为超时</small
      >
      <el-button type="primary" link @click="open()"
        >查看全部待办 <span aria-hidden="true"> →</span></el-button
      >
    </div>
    <div v-if="summaryError" class="failure" role="alert">
      {{ summaryError }}
      <el-button type="primary" link :loading="loading" @click="loadSummary"
        >重试</el-button
      >
    </div>
    <template v-else>
      <div class="metrics">
        <button
          v-for="m in metrics"
          :key="m.key"
          type="button"
          :class="m.tone"
          @click="open(m.key)"
        >
          <span>{{ m.label }}</span
          ><strong>{{ m.count ?? "—" }}</strong>
        </button>
      </div>
      <div class="today">
        <span
          >今日新增 <b>{{ dashboard?.openedToday ?? "—" }}</b></span
        >
        <span
          >今日解决 <b>{{ dashboard?.closedToday ?? "—" }}</b></span
        >
        <span
          >平均用时 <b>{{ elapsed(dashboard?.averageSeconds) }}</b></span
        >
        <small>含自动恢复，忽略和重新打开不计入解决</small>
      </div>
    </template>
  </section>
  <el-drawer
    v-model="visible"
    title="告警待办"
    size="min(760px, 100vw)"
    append-to-body
    destroy-on-close
    @close="close"
  >
    <div class="queue">
      <form class="filters" @submit.prevent="search">
        <el-select
          v-model="filter.alertState"
          aria-label="处理状态"
          @change="search"
        >
          <el-option
            v-for="s in states"
            :key="s.key"
            :label="s.label"
            :value="s.key"
          />
        </el-select>
        <el-select
          v-model="filter.source"
          clearable
          placeholder="全部来源"
          aria-label="业务来源"
          @change="search"
        >
          <el-option
            v-for="s in availableSources"
            :key="s.value"
            :label="s.label"
            :value="s.value"
          />
        </el-select>
        <el-select
          v-model="filter.alertLevel"
          clearable
          placeholder="全部级别"
          aria-label="告警级别"
          @change="search"
        >
          <el-option label="紧急" value="URGENT" /><el-option
            label="警告"
            value="WARNING"
          />
        </el-select>
        <el-select
          v-model="filter.alertDays"
          clearable
          placeholder="全部时间"
          aria-label="首次发布时间"
          @change="search"
        >
          <el-option
            v-for="days in [1, 7, 30, 90]"
            :key="days"
            :label="days === 1 ? '近 24 小时' : '近 ' + days + ' 天'"
            :value="days"
          />
        </el-select>
        <el-input
          v-model="filter.keyword"
          clearable
          placeholder="搜索标题或内容"
          aria-label="搜索标题或内容"
          maxlength="120"
          @clear="search"
        />
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="open()">重置</el-button>
      </form>
      <div class="results">
        <span aria-live="polite">{{
          busy ? "查询中…" : error ? "查询失败" : "共 " + total + " 条"
        }}</span>
        <el-button type="primary" link :loading="busy" @click="refresh"
          >刷新待办</el-button
        >
      </div>
      <el-alert v-if="error" :title="error" type="error" :closable="false">
        <el-button type="primary" link @click="loadPage()">重试</el-button>
      </el-alert>
      <el-skeleton v-else-if="busy" :rows="4" animated />
      <el-empty
        v-else-if="!rows.length"
        :image-size="84"
        description="暂无符合条件的告警"
      />
      <article v-for="row in rows" v-else :key="row.id" class="item">
        <div class="tags">
          <el-tag
            size="small"
            :type="Number(row.priority) >= 9 ? 'danger' : 'warning'"
            >{{ Number(row.priority) >= 9 ? "紧急" : "警告" }}</el-tag
          >
          <el-tag
            v-if="row.alert"
            size="small"
            :type="alertMeta(row.alert.state)?.tone"
            >{{ alertMeta(row.alert.state)?.label }}</el-tag
          >
          <span>{{ sourceName(row.source) }}</span>
          <span v-if="Number(row.repeatCount) > 0"
            >累计 {{ Number(row.repeatCount) + 1 }} 次</span
          >
          <span v-if="row.openSeconds != null" :class="{ late: timedOut(row) }"
            >{{ timedOut(row) ? "已超时 · " : "已持续 "
            }}{{ elapsed(row.openSeconds) }}</span
          >
        </div>
        <h3>{{ row.title }}</h3>
        <div class="line">
          <div>
            <span>发布于 {{ stamp(row.publishTime) }}</span>
            <span v-if="row.lastRepeatTime"
              >最近发生 {{ stamp(row.lastRepeatTime) }}</span
            >
            <span v-if="row.alert?.operator"
              >最近操作 {{ row.alert.operator }} ·
              {{ stamp(row.alert.time) }}</span
            >
          </div>
          <el-button
            type="primary"
            plain
            :aria-label="'查看并跟进 ' + row.title"
            @click="detail?.open(row)"
            >查看详情</el-button
          >
        </div>
      </article>
      <el-pagination
        v-if="total > 10 && !error"
        :current-page="page"
        :total="total"
        :page-size="10"
        :pager-count="5"
        small
        layout="prev,pager,next"
        @current-change="loadPage"
      />
    </div>
  </el-drawer>
  <NoticeDetails
    ref="detail"
    @changed="updates.emit()"
    @records="id => records?.open(id)"
  />
  <NoticeRecords v-if="canViewRecords" ref="records" />
</template>
<style scoped lang="scss">
.follow-up {
  display: grid;
  grid-template-columns: minmax(160px, 0.75fr) minmax(260px, 1.5fr) minmax(
      240px,
      1.3fr
    );
  gap: 20px;
  align-items: center;
  padding: 18px 20px;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-lg);
}

.lead h2,
.item h3 {
  margin: 0;
  font-size: var(--ra-font-md);
  font-weight: 600;
}

.lead {
  display: grid;
  gap: 5px;
  justify-items: start;
}

small,
.tags,
.line,
.results {
  font-size: var(--ra-font-xs);
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.failure {
  grid-column: 2/-1;
  color: var(--el-color-danger);
}

.metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;

  button {
    display: grid;
    gap: 5px;
    padding: 10px 12px;
    font-size: var(--ra-font-sm);
    color: var(--el-text-color-regular);
    text-align: left;
    cursor: pointer;
    background: var(--el-fill-color-extra-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--ra-radius-md);

    &:hover,
    &:focus-visible {
      background: var(--el-color-primary-light-9);
      border-color: var(--el-color-primary-light-5);
    }
  }

  strong {
    font-size: 22px;
    font-variant-numeric: tabular-nums;
  }

  .primary strong {
    color: var(--el-color-primary);
  }

  .danger strong {
    color: var(--el-color-danger);
  }

  .warning strong {
    color: var(--el-color-warning);
  }
}

.today {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: var(--ra-font-sm);
  color: var(--el-text-color-regular);
}

.today b {
  color: var(--el-text-color-primary);
}

.today small {
  width: 100%;
}

.filters {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.filters .el-input {
  grid-column: span 2;
}

.filters .el-button {
  margin: 0;
}

.results,
.line,
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.results,
.line {
  justify-content: space-between;
}

.results {
  margin: 14px 0;
}

.item {
  padding: 16px;
  margin-bottom: 12px;
  overflow-wrap: anywhere;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-md);
}

.item h3 {
  margin: 10px 0;
  line-height: 1.55;
}

.line > div {
  display: grid;
  gap: 3px;
}

.late {
  font-weight: 600;
  color: var(--el-color-danger);
}

.queue .el-pagination {
  justify-content: center;
}

@media (width <= 1120px) {
  .follow-up {
    grid-template-columns: 1fr 1.3fr;
    gap: 12px;
  }

  .today {
    grid-column: 1/-1;
  }
}

@media (width <= 680px) {
  .follow-up {
    grid-template-columns: minmax(0, 1fr);
    padding: 14px;
  }

  .lead {
    grid-template-columns: 1fr auto;
    align-items: center;
  }

  .lead small {
    grid-area: 2/1/3/3;
  }

  .failure {
    grid-column: auto;
  }

  .filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .metrics button {
    padding: 9px;
  }

  .item {
    padding: 12px;
  }
}
</style>
