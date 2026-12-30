<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import {
  compensationRoute,
  REPAIR_CODE
} from "@/views/monitor/task-compensation/runs";
import type { AnalyticsTaskOverview } from "@/api/analytics";
import { getTaskLogStatusMeta } from "@/views/monitor/logs/operation/status";
import ChartCard from "../components/ChartCard.vue";
import { formatNumber } from "../utils/format";
import { archiveGap, statusCounts } from "./outcomes";

const router = useRouter();
const props = defineProps<{ data: AnalyticsTaskOverview }>();
const emit = defineEmits<{
  logs: [row: { status: string; taskName?: string; executionId?: string }];
}>();
const states = computed(() =>
  statusCounts(props.data).map(item => ({
    ...item,
    ...getTaskLogStatusMeta(item.status)
  }))
);
const gapsOnly = ref(false);
const rows = computed(() =>
  (props.data.recentImageArchives ?? []).map(row => ({
    ...row,
    gap: archiveGap(row),
    label: getTaskLogStatusMeta(row.status).label
  }))
);
const gaps = computed(() =>
  rows.value.filter(row => row.gap != null && row.gap > 0)
);
watch(rows, () => {
  gapsOnly.value = false;
});
</script>

<template>
  <div class="task-outcomes">
    <div class="states" aria-label="按状态查看任务日志">
      <button
        v-for="item in states"
        :key="item.status"
        type="button"
        class="state"
        :class="'is-' + item.tone"
        :title="item.description"
        :disabled="!item.count"
        @click="emit('logs', { status: item.status })"
      >
        <span>{{ item.label }}</span
        ><strong>{{ formatNumber(item.count ?? 0) }}</strong>
      </button>
    </div>
    <ChartCard
      v-if="rows.length"
      title="每日图片归档"
      :scope="'最近 ' + rows.length + ' 次'"
      description="按单次执行统计。补齐任务只记录当次缺口，今日剩余量请核对库存。"
    >
      <div class="archive-head">
        <span
          >有归档缺口 <strong>{{ gaps.length }}</strong> 次</span
        >
        <el-button
          v-perms="'monitor:taskCompensation:trigger'"
          type="primary"
          link
          @click="router.push(compensationRoute(REPAIR_CODE))"
          >核对今日库存</el-button
        >
        <el-switch
          v-model="gapsOnly"
          active-text="仅看有缺口"
          :disabled="!gaps.length"
        />
      </div>
      <div class="archive-list">
        <div
          v-for="(row, i) in gapsOnly ? gaps : rows"
          :key="row.executionId || i"
          class="archive"
        >
          <div class="archive-time">
            <strong>{{
              row.startTime?.replace("T", " ").slice(0, 16) || "时间未记录"
            }}</strong>
            <span
              >{{ row.taskCode === REPAIR_CODE ? "缺口补齐" : "每日下载" }} ·
              {{ row.label }}</span
            >
          </div>
          <div class="archive-counts">
            <span
              >目标 <b>{{ row.targetCount ?? "—" }}</b></span
            >
            <span
              >下载 <b>{{ row.downloadedCount ?? "—" }}</b></span
            >
            <span
              >归档 <b>{{ row.archivedCount ?? "—" }}</b></span
            >
          </div>
          <div class="coverage">
            <span v-if="row.gap == null">{{
              row.targetCount === 0 ? "无目标" : "未记录"
            }}</span>
            <template v-else>
              <span :class="row.gap ? 'missing' : 'complete'">{{
                row.gap ? "缺 " + row.gap + " 张" : "已达标"
              }}</span>
              <el-progress
                :percentage="
                  Math.min(
                    100,
                    Math.round(
                      (100 * (row.archivedCount ?? 0)) / (row.targetCount || 1)
                    )
                  )
                "
                :show-text="false"
                :status="row.gap ? 'warning' : 'success'"
              />
            </template>
          </div>
          <el-button link type="primary" @click="emit('logs', row)">{{
            row.executionId ? "本次日志" : "相关日志"
          }}</el-button>
        </div>
      </div>
    </ChartCard>
  </div>
</template>

<style scoped lang="scss">
.task-outcomes {
  display: grid;
  gap: var(--ra-space-md);
  min-width: 0;
}

.states {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.state {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 7px 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;

  &:hover:enabled {
    color: var(--el-color-primary);
    border-color: var(--el-color-primary);
  }

  &:disabled {
    color: var(--el-text-color-secondary);
    cursor: default;
    background: var(--el-fill-color-light);
  }

  &.is-danger:enabled strong {
    color: var(--el-color-danger);
  }

  &.is-warning:enabled strong {
    color: var(--el-color-warning-dark-2);
  }
}

.archive-head {
  flex-wrap: wrap;
}

.archive-head,
.archive-counts {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.archive-head,
.archive {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-regular);
}

.archive-list {
  max-height: 300px;
  overflow: auto;
}

.archive {
  display: grid;
  grid-template-columns:
    minmax(140px, 1fr) minmax(208px, 1.3fr) minmax(80px, 0.7fr)
    auto;
  gap: 8px 24px;
  align-items: center;
  padding: 12px 4px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.archive-time,
.coverage {
  display: grid;
  gap: 4px;
}

.archive-time span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.archive-counts b {
  color: var(--el-text-color-primary);
}

.missing {
  color: var(--el-color-warning-dark-2);
}

.complete {
  color: var(--el-color-success-dark-2);
}

@media (width <= 960px) {
  .archive {
    grid-template-columns: 1fr auto;
    gap: 10px;
  }

  .archive-counts {
    grid-row: 2;
    grid-column: 1 / -1;
  }

  .coverage {
    grid-row: 3;
    grid-column: 1;
  }

  .archive :deep(.el-button) {
    grid-row: 1;
    grid-column: 2;
  }
}
</style>
