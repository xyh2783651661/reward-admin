<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import dayjs from "dayjs";
import {
  getAccessFailureGroups,
  getSystemLogsList,
  type AccessFailureGroup
} from "@/api/logs";
import { getErrorMessage, resultData } from "@/utils/error";

const props = defineProps<{ filters: Record<string, unknown> }>();
defineEmits<{ detail: [row: Record<string, any>] }>();
const visible = ref(false);
const busy = ref(false);
const error = ref("");
const withParams = ref(false);
const list = ref<AccessFailureGroup[]>([]);
const truncated = ref(false);
const selected = ref<AccessFailureGroup>();
const rows = ref<Record<string, any>[]>([]);
const page = ref(1);
const total = ref(0);
const windowHours = ref(24);
const choices = [
  { label: "近 1 小时", value: 1 },
  { label: "近 24 小时", value: 24 },
  { label: "近 7 天", value: 168 }
];
const extent = ref<string[]>([]);
const count = computed(() =>
  list.value.reduce((n, g) => n + Number(g.count), 0)
);
const groupList = ref<HTMLElement>();
let scrollTop = 0;
let seq = 0;
let base: Record<string, unknown> = {};

function open() {
  const { requestTime, ...rest } = props.filters;
  base = { ...rest, success: "false" };
  extent.value =
    Array.isArray(requestTime) &&
    requestTime.length === 2 &&
    requestTime.every(Boolean)
      ? [...requestTime]
      : [];
  windowHours.value = extent.value.length ? 0 : 24;
  withParams.value = false;
  visible.value = true;
  void refresh();
}
defineExpose({ open });

async function refresh() {
  const id = ++seq;
  selected.value = undefined;
  busy.value = true;
  error.value = "";
  list.value = [];
  truncated.value = false;
  if (windowHours.value) {
    const now = dayjs();
    extent.value = [now.subtract(windowHours.value, "hour"), now].map(d =>
      d.format("YYYY-MM-DD HH:mm:ss")
    );
  }
  base = {
    ...base,
    requestTime: [...extent.value],
    withParams: withParams.value
  };
  try {
    const data = resultData(await getAccessFailureGroups(base));
    if (id !== seq) return;
    list.value = data.groups;
    truncated.value = data.hasMore;
    if (groupList.value) groupList.value.scrollTop = 0;
  } catch (e) {
    if (id === seq) error.value = getErrorMessage(e, "失败聚合加载失败");
  } finally {
    if (id === seq) busy.value = false;
  }
}
async function inspect(group: AccessFailureGroup, current = 1) {
  if (!selected.value) scrollTop = groupList.value?.scrollTop ?? 0;
  const id = ++seq;
  selected.value = group;
  page.value = current;
  rows.value = [];
  busy.value = true;
  error.value = "";
  try {
    const data = resultData(
      await getSystemLogsList({
        ...base,
        uri: group.uri,
        method: group.method,
        failureMinute: group.minute,
        current,
        size: 10,
        compact: true
      })
    );
    if (id !== seq) return;
    total.value = Number(data.total);
    rows.value = data.records;
  } catch (e) {
    if (id === seq) error.value = getErrorMessage(e, "原始记录加载失败");
  } finally {
    if (id === seq) busy.value = false;
  }
}
function back() {
  ++seq;
  busy.value = false;
  selected.value = undefined;
  error.value = "";
  void nextTick(() => {
    if (groupList.value) groupList.value.scrollTop = scrollTop;
  });
}
</script>

<template>
  <el-drawer
    v-model="visible"
    size="min(760px,100%)"
    title="失败请求聚合"
    append-to-body
    @close="seq++"
  >
    <div class="failures">
      <template v-if="!selected">
        <div class="filters">
          <el-segmented
            v-model="windowHours"
            :options="choices"
            @change="refresh"
          />
          <el-checkbox v-model="withParams" @change="refresh"
            >仅有入参记录</el-checkbox
          >
          <el-button :loading="busy" @click="refresh">刷新</el-button>
        </div>
        <span class="note"
          >{{ windowHours ? "" : "沿用所选时间 · "
          }}{{ extent.join(" 至 ") }}</span
        >
        <span class="note"
          >沿用其他筛选条件，只统计应用记录的失败。按分钟、方法和接口合并，次数多的排在前面。</span
        >
      </template>
      <div v-else>
        <el-button link type="primary" @click="back">← 返回聚合</el-button>
        <h3>{{ selected.method }} {{ selected.uri || "未记录路径" }}</h3>
        <span class="note"
          >{{ selected.minute.slice(0, 16) }} · 共 {{ selected.count }} 条 ·
          最长 {{ selected.peakMs }} ms</span
        >
      </div>
      <el-alert
        v-if="error"
        type="error"
        :closable="false"
        :title="error"
        show-icon
      >
        <el-button
          link
          type="primary"
          @click="selected ? inspect(selected, page) : refresh()"
          >重试</el-button
        >
      </el-alert>
      <div v-else-if="busy" v-loading="true" class="pending" />
      <template v-else-if="selected">
        <el-table :data="rows" row-key="id" height="100%" class="rows">
          <el-table-column label="请求时间" width="105"
            ><template #default="{ row }">{{
              dayjs(row.createdTime).format("HH:mm:ss")
            }}</template></el-table-column
          >
          <el-table-column label="耗时" width="98"
            ><template #default="{ row }"
              >{{ row.timeCost ?? "—" }} ms</template
            ></el-table-column
          >
          <el-table-column
            label="Trace ID"
            prop="traceId"
            min-width="150"
            show-overflow-tooltip
          />
          <el-table-column
            label="操作人"
            prop="operatorName"
            width="118"
            show-overflow-tooltip
          />
          <el-table-column label="明细" width="86" fixed="right"
            ><template #default="{ row }">
              <el-button
                v-if="row.hasDetail"
                link
                type="primary"
                @click="$emit('detail', row)"
                >详情</el-button
              >
              <span v-else class="note">无明细</span>
            </template></el-table-column
          >
        </el-table>
        <el-pagination
          v-if="total > 10"
          :current-page="page"
          :page-size="10"
          :total="total"
          :pager-count="5"
          layout="prev,pager,next"
          @current-change="p => inspect(selected, p)"
        />
      </template>
      <template v-else-if="list.length">
        <div class="summary">
          {{ truncated ? "仅展示前 100 组" : list.length + " 组" }} ·
          {{ count }} 次失败
        </div>
        <div ref="groupList" class="groups">
          <button
            v-for="g in list"
            :key="JSON.stringify([g.minute, g.method, g.uri])"
            type="button"
            @click="inspect(g)"
          >
            <span class="endpoint"
              ><b>{{ g.method }} {{ g.uri || "未记录路径" }}</b>
              <span class="note"
                >{{ g.firstSeen.slice(5) }} – {{ g.lastSeen.slice(11) }} · 最长
                {{ g.peakMs }} ms</span
              >
            </span>
            <strong>{{ g.count }} 次</strong
            ><span class="link">查看记录 →</span>
          </button>
        </div>
      </template>
      <el-empty v-else description="所选范围内没有失败记录" />
    </div>
  </el-drawer>
</template>

<style scoped lang="scss">
.failures {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  font-size: 14px;
  color: var(--el-text-color-primary);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
}

.note {
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}

.pending {
  min-height: 140px;
}

.groups,
.rows {
  min-height: 0;
  overflow: auto;
}

.summary {
  padding: 10px 12px;
  font-weight: 600;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.groups button {
  display: flex;
  gap: 14px;
  align-items: center;
  width: 100%;
  padding: 14px 8px;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.groups button:hover {
  background: var(--el-fill-color-light);
}

.endpoint {
  display: grid;
  flex: 1;
  gap: 6px;
  min-width: 0;
}

.endpoint b,
h3 {
  overflow-wrap: anywhere;
}

strong {
  color: var(--el-color-danger);
}

.link {
  color: var(--el-color-primary);
}

h3 {
  margin: 12px 0 6px;
}

@media (width <= 520px) {
  .groups button {
    flex-wrap: wrap;
    gap: 8px;
  }

  .endpoint {
    flex-basis: 100%;
  }

  .link {
    margin-left: auto;
  }
}
</style>
