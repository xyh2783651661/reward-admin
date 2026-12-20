<script setup lang="ts">
import { computed, toRef } from "vue";
import {
  getAnalyticsWordAtlasOverview,
  type AnalyticsWordAtlasOverview
} from "@/api/analytics";
import AnalyticsNote from "./AnalyticsNote.vue";
import AnalyticsState from "./AnalyticsState.vue";
import DataTable from "./DataTable.vue";
import Readout from "./Readout.vue";
import { useAnalyticsQuery } from "../composables/useAnalyticsQuery";
import { formatDuration, formatNumber } from "../utils/format";

const props = defineProps<{ range: number }>();

const { data, loading, error, load } =
  useAnalyticsQuery<AnalyticsWordAtlasOverview>(
    days => getAnalyticsWordAtlasOverview(days),
    { range: toRef(props, "range"), errorLabel: "加载 Word Atlas 统计失败" }
  );

/** 日统计折线用于今日快照读数下方的变化提示，缺失时不补 0 */
const reviewSpark = computed(() =>
  (data.value?.dailyStats ?? []).map(i => i.reviews)
);
const newWordSpark = computed(() =>
  (data.value?.dailyStats ?? []).map(i => i.newWords)
);
</script>

<template>
  <section class="block" aria-label="Word Atlas 学习统计">
    <header class="block__head">
      <h2>Word Atlas 学习统计</h2>
      <span>
        复习事件次数与去重词卡数分开；到期与积压为当前卡片投影快照，不从今天倒推历史
      </span>
    </header>

    <AnalyticsState
      :loading="loading"
      :error="error"
      :has-data="!!data"
      empty-text="当前周期暂无 Word Atlas 统计"
      @retry="load"
    />

    <template v-if="data">
      <AnalyticsNote
        v-for="reason in data.unavailableReasons"
        :key="reason"
        type="warning"
        title="口径提示"
      >
        {{ reason }}
      </AnalyticsNote>
      <AnalyticsNote title="到期口径">
        {{ data.dueSnapshotNote }}（历史到期快照可用：{{
          data.historicalDueSnapshotAvailable ? "是" : "否"
        }}）
      </AnalyticsNote>

      <div class="wordatlas__grid">
        <Readout
          label="区间复习事件次数"
          :value="data.reviewEventCount"
          size="lead"
          :caption="`${data.startDate} ~ ${data.endDate}`"
          hint="来自 wa_learning_event 的 CARD_REVIEW 事件条数，可与去重词卡数交叉核对"
        />
        <Readout
          label="区间去重词卡数"
          :value="data.distinctReviewedCards"
          size="lead"
          hint="区间内被复习过的去重词卡数（DISTINCT word_id），不代表复习次数"
        />
        <Readout
          label="今日复习事件"
          :value="data.reviewedTodayEvents"
          :caption="`去重词卡 ${formatNumber(data.reviewedTodayCards)}`"
        />
        <Readout
          label="今日到期（当前快照）"
          :value="data.dueTodayCards"
          hint="当前卡片投影中 due_ms 落在今日的数量，不是历史当日到期快照"
        />
        <Readout
          label="当前积压（当前快照）"
          :value="data.overdueCards"
          hint="当前卡片投影中 due_ms 早于今日零点的数量"
        />
        <Readout label="词卡总数" :value="data.totalCards" />
        <Readout
          label="今日新学（日统计）"
          :value="data.todayNewWords"
          :spark="newWordSpark"
          hint="来自 wa_day_stat；当日无日统计行时显示不可用，不补 0"
        />
        <Readout
          label="今日复习次数（日统计）"
          :value="data.todayDayStatReviews"
          :spark="reviewSpark"
          hint="来自 wa_day_stat，按客户端本地日期汇总"
        />
        <Readout
          label="今日正确次数（日统计）"
          :value="data.todayCorrect"
          hint="来自 wa_day_stat；没有日统计行时显示不可用"
        />
      </div>

      <h3 class="wordatlas__title">按日统计快照</h3>
      <DataTable
        :data="data.dailyStats"
        empty-text="区间内无日统计快照（wa_day_stat 无记录）"
      >
        <el-table-column prop="statDate" label="日期" width="120" />
        <el-table-column
          prop="newWords"
          label="新学词数"
          align="right"
          width="110"
        />
        <el-table-column
          prop="reviews"
          label="复习次数"
          align="right"
          width="110"
        />
        <el-table-column
          prop="correct"
          label="正确次数"
          align="right"
          width="110"
        />
        <el-table-column label="活跃时长" align="right" width="130">
          <template #default="{ row }">
            {{ formatDuration((row.activeSeconds ?? 0) * 1000) }}
          </template>
        </el-table-column>
      </DataTable>
    </template>
  </section>
</template>

<style scoped lang="scss">
.wordatlas__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: var(--ra-space-md);
  margin: var(--ra-space-md) 0;
}

.wordatlas__title {
  margin: var(--ra-space-lg) 0 var(--ra-space-sm);
  font-size: var(--ra-font-base);
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
