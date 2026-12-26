<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import {
  getInteractionEventSummary,
  type InteractionEventSummary
} from "@/api/analytics";
import { getErrorMessage } from "@/utils/error";
import AnalyticsNote from "./AnalyticsNote.vue";
import DataTable from "./DataTable.vue";
import Readout from "./Readout.vue";
import { formatDuration, formatNumber } from "../utils/format";

const props = defineProps<{ range: number }>();

const data = ref<InteractionEventSummary | null>(null);
const loading = ref(false);
const error = ref("");
let requestId = 0;

async function load() {
  const id = ++requestId;
  data.value = null;
  loading.value = true;
  error.value = "";
  try {
    const res = await getInteractionEventSummary(props.range);
    if (id !== requestId) return;
    data.value = res.data ?? null;
  } catch (e) {
    if (id !== requestId) return;
    error.value = getErrorMessage(e, "加载交互事件聚合失败");
  } finally {
    if (id === requestId) loading.value = false;
  }
}

watch(() => props.range, load);
onMounted(load);
</script>

<template>
  <section class="block" aria-label="交互事件聚合">
    <header class="block__head">
      <h2>交互事件聚合</h2>
      <span>
        仅最小化白名单步骤（匿名流程 ID / 步骤 / 结果 / 端 / 版本 /
        耗时），不采集正文、成绩或用户身份；默认关闭采集
      </span>
    </header>

    <el-skeleton v-if="loading && !data" :rows="3" animated />
    <el-result
      v-else-if="error && !data"
      icon="error"
      title="加载交互事件聚合失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" @click="load">重新加载</el-button>
      </template>
    </el-result>

    <template v-else-if="data">
      <AnalyticsNote v-if="!data.enabled" type="warning" title="采集未开启">
        当前服务默认关闭交互事件采集（开关
        reward.interaction-event.enabled=false），
        不记录真实用户行为；以下仅显示开关状态与聚合口径，聚合结果不可用时不造数。
      </AnalyticsNote>
      <AnalyticsNote
        v-if="!data.available && data.unavailableReason"
        type="warning"
        title="聚合不可用原因"
      >
        {{ data.unavailableReason }}
      </AnalyticsNote>

      <div class="events__grid">
        <Readout
          label="采集开关"
          :value="data.enabled ? 1 : 0"
          :caption="data.enabled ? '已开启' : '默认关闭'"
          hint="开关由 reward.interaction-event.enabled 控制，关闭时不记录任何行为事件"
        />
        <Readout
          label="窗口内记录条数"
          :value="data.recordedInRange"
          hint="仅统计当前进程内环形缓冲中落在统计窗口内的匿名事件"
        />
        <Readout
          label="接收"
          :value="data.accepted"
          hint="通过白名单步骤、非空校验并首次出现的匿名事件"
        />
        <Readout
          label="去重"
          :value="data.deduplicated"
          hint="相同匿名 flowId + 步骤 + 结果 + 端的重复上报只计一次"
        />
        <Readout
          label="拒绝"
          :value="data.rejected"
          hint="不在白名单步骤或缺少必要字段的事件不进入聚合"
        />
      </div>

      <DataTable :data="data.rows" empty-text="当前窗口内无可用聚合样本">
        <el-table-column label="端" width="130">
          <template #default="{ row }">{{ row.client ?? "—" }}</template>
        </el-table-column>
        <el-table-column label="版本" width="120">
          <template #default="{ row }">{{ row.version ?? "—" }}</template>
        </el-table-column>
        <el-table-column prop="step" label="步骤" min-width="160" />
        <el-table-column prop="result" label="结果" width="100" />
        <el-table-column label="次数" width="100" align="right">
          <template #default="{ row }">{{ formatNumber(row.count) }}</template>
        </el-table-column>
        <el-table-column label="平均耗时" width="120" align="right">
          <template #default="{ row }">
            {{ row.avgCostMs == null ? "—" : formatDuration(row.avgCostMs) }}
          </template>
        </el-table-column>
      </DataTable>
    </template>
  </section>
</template>

<style scoped lang="scss">
.events__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: var(--ra-space-md);
  margin: var(--ra-space-md) 0;
}
</style>
