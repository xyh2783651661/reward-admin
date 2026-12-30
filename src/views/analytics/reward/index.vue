<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { hasPerms } from "@/utils/auth";
import { getRewardUserPage } from "@/api/reward";
import { stageLabel, rewardLabel } from "./labels";
import {
  getAnalyticsRewardOverview,
  type AnalyticsRewardOverview
} from "@/api/analytics";
import AnalyticsChart from "../components/AnalyticsChart.vue";
import AnalyticsPage from "../components/AnalyticsPage.vue";
import AnalyticsPageHeader from "../components/AnalyticsPageHeader.vue";
import AnalyticsState from "../components/AnalyticsState.vue";
import Chapter from "../components/Chapter.vue";
import DataTable from "../components/DataTable.vue";
import FactList, { type Fact } from "../components/FactList.vue";
import type { Finding } from "../components/types";
import FindingsSection from "../components/FindingsSection.vue";
import LeadStrip from "../components/LeadStrip.vue";
import RateBar from "../components/RateBar.vue";
import Readout from "../components/Readout.vue";
import StatsMetaLine from "../components/StatsMetaLine.vue";
import { useAnalyticsQuery } from "../composables/useAnalyticsQuery";
import { SEMANTIC, cartesianOption, rankingOption } from "../utils/chartTheme";
import { formatNumber, formatPercent, successRateTone } from "../utils/format";
import { peakIndex, sum } from "../utils/series";

defineOptions({ name: "AnalyticsReward" });

const route = useRoute();
const router = useRouter();
const userId = computed(() =>
  route.query.userId === undefined ? undefined : Number(route.query.userId)
);
const canChoose =
  hasPerms("analytics:reward:view") || hasPerms("config:user:view");
const users = ref<Array<{ id: number; nickName: string }>>([]);
let generation = 0;
async function findUsers(nickName = "") {
  const id = ++generation;
  try {
    const res = await getRewardUserPage({ current: 1, size: 30, nickName });
    if (id === generation)
      users.value = (res.data?.records ?? []).map(({ id, nickName }) => ({
        id,
        nickName
      }));
  } catch {
    if (id === generation) users.value = [];
  }
}
function chooseUser(id?: number) {
  void router.replace({
    path: route.path,
    query: { ...route.query, userId: id || undefined }
  });
}
const { data, meta, loading, error, load } =
  useAnalyticsQuery<AnalyticsRewardOverview>(
    () => getAnalyticsRewardOverview(userId.value),
    { errorLabel: "加载成绩分析数据失败" }
  );

watch(userId, () => {
  if (route.path !== "/analytics/reward/index") return;
  data.value = null;
  meta.value = null;
  void load();
});
const scoreTrend = computed(() => data.value?.scoreTrend ?? []);
const rankTrend = computed(() => data.value?.rankTrend ?? []);

const totalReward = computed(() =>
  sum(scoreTrend.value.map(i => i.totalReward))
);

const lead = computed(() => ({
  rateSpark: scoreTrend.value.map(i => i.scoreRate),
  rewardSpark: scoreTrend.value.map(i => i.totalReward)
}));

const latestExam = computed(() => scoreTrend.value.at(-1));

const findingRules =
  "科目平均得分率差（未舍入）< 0 记为低于目标，仅展示差距最大的 3 个科目；最近一次考试仅在明确可比时提示排名下降";

type TargetGapRow = NonNullable<
  AnalyticsRewardOverview["targetGapStats"]
>[number];

/**
 * UX-W-R3：平均得分率差（百分点）——优先使用后端未舍入精确值，旧数据回退到 1 位展示值。
 * 未知（缺满分/目标）返回 null，不当作 0。
 */
function meanScoreRateGap(row: TargetGapRow): number | null {
  if (row.meanScoreRateGap !== undefined) return row.meanScoreRateGap;
  return row.avgGapPercentagePoints ?? null;
}

/**
 * UX-W-R3：平均得分率是否达到目标，只按未舍入差的正负判定。
 * - 后端给 meanReached 时直接使用（>=0 达标，<0 低于目标，null 未知）；
 * - 仅有未舍入差值时按 >=0 判定；
 * - 只有四舍五入后的 0 时无法分辨正负，按未知处理（不判达标，避免 -0.04 舍入成 0 误判）。
 */
function meanReachedTarget(row: TargetGapRow): boolean | null {
  if (row.meanReached !== undefined && row.meanReached !== null)
    return row.meanReached;
  if (row.meanScoreRateGap !== undefined && row.meanScoreRateGap !== null)
    return row.meanScoreRateGap >= 0;
  const rounded = row.avgGapPercentagePoints;
  if (rounded == null) return null;
  if (rounded === 0) return null;
  return rounded > 0;
}

function gapLabel(row: TargetGapRow): string {
  const value = meanScoreRateGap(row);
  if (value == null || meanReachedTarget(row) === null) return "—";
  if (value !== 0 && Math.abs(value) < 0.01)
    return value < 0 ? "低于目标不足 0.01" : "超过目标不足 0.01";
  return `${value > 0 ? "+" : ""}${formatNumber(value, 2)}`;
}

function gapClass(row: TargetGapRow): string {
  const reached = meanReachedTarget(row);
  return reached == null ? "" : reached ? "text-positive" : "text-negative";
}

const findings = computed<Finding[]>(() => {
  const d = data.value;
  if (!d) return [];
  const list: Finding[] = [];
  // UX-W-R3：预警与平均达标卡片共用「未舍入平均得分率差 < 0」口径，不再用达标率 < 50% 代替均值。
  // 未知不判低于目标；案例 100 与 0 分（目标 90）平均 50、差 -40pp → 预警。
  const behind = (d.targetGapStats ?? [])
    .filter(s => meanReachedTarget(s) === false)
    .sort((a, b) => (meanScoreRateGap(a) ?? 0) - (meanScoreRateGap(b) ?? 0));
  for (const s of behind.slice(0, 3)) {
    const rawGapText =
      s.avgGap == null
        ? ""
        : `（平均 ${formatNumber(s.avgScore, 1)} 分，目标 ${formatNumber(s.avgTarget, 1)} 分）`;
    list.push({
      level: "warning",
      module: "成绩",
      title: `${s.subjectName} 平均得分率低于目标`,
      evidence: `平均得分率差 ${gapLabel(s)} 个百分点${rawGapText}，达标科次 ${s.aboveCount} / ${s.count}（达标率 ${formatPercent(s.achievementRate)}）`
    });
  }
  const rank = rankTrend.value;
  if (rank.length >= 2) {
    const last = rank[rank.length - 1];
    const prev = rank[rank.length - 2];
    // UX-W W1/cases D+H：只有明确可比（同账号/学段/类型/范围）才生成进退步结论；
    // 跨账号或跨范围的相邻点不比较，避免「班级第5→年级第30=退步25名」的误判。
    if (
      last.comparableWithPrevious === true &&
      last.rankValue > prev.rankValue
    ) {
      list.push({
        level: "info",
        module: "成绩",
        title: "最近一次考试排名下降",
        evidence: `${prev.examName} 第 ${prev.rankValue} 名 → ${last.examName} 第 ${last.rankValue} 名（下降 ${last.rankValue - prev.rankValue} 名，均为${last.rankScope ?? "同一"}范围）`
      });
    }
  }
  return list;
});

const trendFacts = computed<Fact[]>(() => {
  const t = scoreTrend.value;
  const facts: Fact[] = [];
  if (!t.length) return facts;
  const best = peakIndex(t.map(i => i.scoreRate));
  if (best >= 0)
    facts.push({
      label: "得分率最高的一次",
      value: formatPercent(t[best].scoreRate),
      hint: `${t[best].examName}（${t[best].examDate}）`
    });
  // UX-W-R3：全局总览可能混合多个账号/学段/考试类型，缺少明确可比人群时
  // 不再输出「近期 vs 早期」个人进步结论与「历史最佳排名」提示（保留单点与总体统计）。
  return facts;
});

const subjectFacts = computed<Fact[]>(() => {
  const d = data.value;
  const facts: Fact[] = [];
  if (!d) return facts;
  const subjects = d.subjectStats ?? [];
  if (subjects.length) {
    const top = [...subjects].sort((a, b) => b.avgScoreRate - a.avgScoreRate);
    facts.push({
      label: "得分率最高的科目",
      value: top[0].subjectName,
      hint: formatPercent(top[0].avgScoreRate)
    });
    if (top.length > 1) {
      const low = top[top.length - 1];
      facts.push({
        label: "得分率最低的科目",
        value: low.subjectName,
        hint: formatPercent(low.avgScoreRate)
      });
    }
  }
  const gaps = d.targetGapStats ?? [];
  if (gaps.length) {
    // UX-W-R3：平均达标只按「未舍入平均得分率差」正负判定，未知不判达标，
    // 不能用达标率 >=50% 代替均值判定（100 与 0 分、目标 90：平均 50、差 -40pp → 不达标）。
    const reached = gaps.filter(g => meanReachedTarget(g) === true).length;
    facts.push({
      label: "平均得分率达到目标的科目",
      value: `${reached} / ${gaps.length}`,
      hint: "按未舍入平均得分率差 ≥ 0 判定（跨满分可比；未知不判达标）"
    });
    // 平均分/平均得分率差与达标科次分列：科次按每次考试的得分率 vs 目标率逐次判定。
    const aboveTotal = gaps.reduce((acc, g) => acc + (g.aboveCount ?? 0), 0);
    const countTotal = gaps.reduce((acc, g) => acc + (g.count ?? 0), 0);
    facts.push({
      label: "达标科次",
      value: `${formatNumber(aboveTotal)} / ${formatNumber(countTotal)}`,
      hint: "按每次考试得分率与目标率逐次判定，与均值达标分列"
    });
  }
  return facts;
});

const subjectRateOption = computed(() =>
  rankingOption({
    items: (data.value?.subjectStats ?? []).map(s => ({
      name: s.subjectName,
      value: s.avgScoreRate,
      note: `平均 ${formatNumber(s.avgScore, 1)} 分 · 最低 ${s.minScore} · 最高 ${s.maxScore} · 共 ${s.count} 次考试`
    })),
    valueName: "平均得分率",
    format: v => formatPercent(v),
    max: 100
  })
);

const gapOption = computed(() =>
  rankingOption({
    items: (data.value?.targetGapStats ?? []).map(s => {
      // 所有科目共用百分点坐标，避免同一根轴上混合分数与百分比。
      const reached = meanReachedTarget(s);
      const value = meanScoreRateGap(s);
      return {
        name: s.subjectName,
        value: reached === null ? null : value,
        color:
          reached === null
            ? SEMANTIC.neutral
            : reached
              ? SEMANTIC.positive
              : SEMANTIC.negative,
        label: reached === null ? "暂无可比数据" : `${gapLabel(s)} 个百分点`,
        note: `达标科次 ${s.aboveCount}/${s.count}（${formatPercent(s.achievementRate)}）`
      };
    }),
    valueName: "平均得分率差（百分点）",
    format: v => `${v > 0 ? "+" : ""}${formatNumber(v, 2)} 个百分点`
  })
);

const scoreTrendOption = computed(() => {
  const t = scoreTrend.value;
  return cartesianOption({
    categories: t.map(i => i.examDate),
    series: [
      {
        name: "奖励金额",
        data: t.map(i => i.totalReward),
        color: SEMANTIC.muted
      },
      {
        name: "得分率",
        type: "line",
        rightAxis: true,
        data: t.map(i => i.scoreRate),
        color: SEMANTIC.primary
      }
    ],
    leftAxis: { name: "奖励" },
    rightAxis: { name: "得分率", formatter: v => `${v}%` },
    tooltipFormatters: {
      奖励金额: v => formatNumber(v, 2),
      得分率: v => formatPercent(v)
    },
    tooltipNote: i => {
      const item = t[i ?? -1];
      if (!item) return undefined;
      // UX-W W1：满分未知时显示「未知」，不把 null 直接拼进文案或当成 0（cases F）。
      const full =
        item.totalFullScore === null ? "未知" : String(item.totalFullScore);
      return `${item.examName} · 总分 ${item.totalScore} / ${full}`;
    },
    xLabel: { rotate: t.length > 8 ? 30 : 0 }
  });
});

const rankOption = computed(() => {
  const t = rankTrend.value;
  const option = cartesianOption({
    categories: t.map(i => i.examDate),
    series: [
      {
        name: "总分排名",
        type: "line",
        data: t.map(i => i.rankValue),
        color: SEMANTIC.primary
      }
    ],
    tooltipFormatters: { 总分排名: v => `第 ${v} 名` },
    tooltipNote: i => t[i ?? -1]?.examName,
    xLabel: { rotate: t.length > 8 ? 30 : 0 }
  });
  // 排名越小越好：反转 Y 轴并只允许整数刻度
  option.yAxis[0] = {
    ...option.yAxis[0],
    inverse: true,
    minInterval: 1,
    axisLabel: { formatter: (v: number) => `第 ${v} 名` }
  };
  option.series[0].label = { show: true, position: "top", fontSize: 11 };
  return option;
});
</script>

<template>
  <AnalyticsPage>
    <AnalyticsPageHeader
      title="成绩分析"
      description="成绩整体趋势、各科目距离目标还有多远（全部历史数据）"
      :loading="loading"
      @refresh="load"
    />
    <div class="flex flex-wrap gap-3 items-center">
      <el-select
        v-if="canChoose"
        :model-value="userId"
        clearable
        filterable
        remote
        :remote-method="findUsers"
        placeholder="全部用户 · 输入昵称查找"
        aria-label="筛选奖励用户"
        style="width: 260px"
        @visible-change="open => open && findUsers()"
        @change="chooseUser"
      >
        <el-option
          v-for="user in users"
          :key="user.id"
          :label="(user.nickName || '未命名用户') + ' · ID ' + user.id"
          :value="user.id"
        />
      </el-select>
      <span v-if="userId">奖励用户 #{{ userId }}</span>
      <el-button
        v-if="userId && hasPerms('config:user:view')"
        link
        type="primary"
        @click="router.push({ path: '/config/user', query: { id: userId } })"
        >查看用户</el-button
      >
      <el-button
        v-if="route.query.userId !== undefined"
        link
        type="primary"
        @click="chooseUser()"
        >全部用户</el-button
      >
    </div>
    <StatsMetaLine :meta="meta" />
    <AnalyticsState
      :loading="loading"
      :error="error"
      :has-data="!!data"
      @retry="load"
    />

    <template v-if="data">
      <LeadStrip>
        <Readout
          size="lead"
          label="考试总数"
          :value="data.totalExams"
          :spark="lead.rateSpark"
          :caption="
            latestExam
              ? `最近：${latestExam.examName}，得分率 ${formatPercent(latestExam.scoreRate)}`
              : ''
          "
        />
        <Readout
          size="lead"
          label="奖励记录数"
          :value="data.totalRewards"
          :spark="lead.rewardSpark"
          :caption="`累计奖励金额 ${formatNumber(totalReward, 2)}`"
        />
        <Readout
          size="lead"
          label="科目数"
          :value="data.subjectStats?.length ?? 0"
        />
      </LeadStrip>

      <FindingsSection :items="findings" :rules="findingRules" />

      <Chapter index="01" question="成绩整体在往哪个方向走？">
        <template #facts>
          <FactList :items="trendFacts" />
        </template>
        <h3 class="pair__title">得分率与奖励金额</h3>
        <p class="chart-note">得分率 = 各科分数合计 / 满分合计</p>
        <AnalyticsChart
          v-if="scoreTrend.length"
          :option="scoreTrendOption"
          :height="300"
          label="历次考试得分率与奖励金额"
        />
        <p v-else class="empty">还没有可用于趋势的考试数据。</p>

        <template v-if="rankTrend.length">
          <h3 class="pair__title pair__title--spaced">总分排名变化</h3>
          <p class="chart-note">排名越靠上越好（纵轴已反转）</p>
          <AnalyticsChart
            :option="rankOption"
            :height="280"
            label="历次考试总分排名变化"
          />
        </template>
      </Chapter>

      <Chapter index="02" question="哪些科目离目标最远？">
        <template #facts>
          <FactList
            :items="subjectFacts"
            note="按每次得分率减去目标得分率，再取平均。差值以百分点表示。"
          />
        </template>
        <div class="pair">
          <div>
            <h3 class="pair__title">科目平均得分率</h3>
            <AnalyticsChart
              v-if="data.subjectStats?.length"
              :option="subjectRateOption"
              :height="Math.max(220, data.subjectStats.length * 40)"
              label="科目平均得分率排行"
            />
            <p v-else class="empty">没有科目成绩数据。</p>
          </div>
          <div>
            <h3 class="pair__title">
              科目目标达成差距（绿色达标，红色未达标）
            </h3>
            <AnalyticsChart
              v-if="data.targetGapStats?.length"
              :option="gapOption"
              :height="Math.max(220, data.targetGapStats.length * 40)"
              label="科目目标达成差距"
            />
            <p v-else class="empty">没有设置目标分的科目。</p>
          </div>
        </div>

        <div class="pair pair--spaced">
          <div>
            <h3 class="pair__title">科目成绩明细</h3>
            <DataTable :data="data.subjectStats">
              <el-table-column prop="subjectName" label="科目" min-width="90" />
              <el-table-column
                prop="count"
                label="考试次数"
                width="90"
                align="right"
              />
              <el-table-column
                prop="avgScore"
                label="平均分"
                width="90"
                align="right"
              />
              <el-table-column label="得分率" width="160">
                <template #default="{ row }">
                  <RateBar
                    :value="row.avgScoreRate"
                    :tone="successRateTone(row.avgScoreRate)"
                  />
                </template>
              </el-table-column>
              <el-table-column
                prop="minScore"
                label="最低"
                width="70"
                align="right"
              />
              <el-table-column
                prop="maxScore"
                label="最高"
                width="70"
                align="right"
              />
            </DataTable>
          </div>
          <div>
            <h3 class="pair__title">科目目标达成明细</h3>
            <DataTable :data="data.targetGapStats">
              <el-table-column prop="subjectName" label="科目" min-width="90" />
              <el-table-column
                prop="avgScore"
                label="平均分"
                width="80"
                align="right"
              />
              <el-table-column
                prop="avgTarget"
                label="目标分"
                width="80"
                align="right"
              />
              <el-table-column
                label="得分率差（百分点）"
                width="150"
                align="right"
              >
                <template #default="{ row }">
                  <span :class="gapClass(row)">{{ gapLabel(row) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="达标率" width="160">
                <template #default="{ row }">
                  <RateBar
                    :value="row.achievementRate"
                    :tone="successRateTone(row.achievementRate)"
                  />
                </template>
              </el-table-column>
              <el-table-column label="达标 / 未达" width="100" align="right">
                <template #default="{ row }">
                  {{ row.aboveCount }} / {{ row.belowCount }}
                </template>
              </el-table-column>
            </DataTable>
          </div>
        </div>
      </Chapter>

      <Chapter index="03" question="明细：考试记录">
        <DataTable :data="data.examResults" empty-text="还没有考试记录">
          <el-table-column prop="examName" label="考试名称" min-width="200" />
          <el-table-column prop="examDate" label="日期" width="120" />
          <el-table-column label="学段" width="100"
            ><template #default="{ row }">{{
              stageLabel(row.stage)
            }}</template></el-table-column
          >
          <el-table-column label="奖励状态" width="120"
            ><template #default="{ row }">{{
              rewardLabel(row.rewardStatus)
            }}</template></el-table-column
          >
          <el-table-column label="确认奖励" width="115"
            ><template #default="{ row }">{{
              row.totalReward ?? "—"
            }}</template></el-table-column
          >
        </DataTable>
      </Chapter>
    </template>
  </AnalyticsPage>
</template>

<style scoped lang="scss">
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ra-space-xl);

  &--spaced {
    margin-top: var(--ra-space-xl);
  }
}

.pair__title {
  margin: 0 0 var(--ra-space-sm);
  font-size: var(--ra-font-base);
  font-weight: 600;
  color: var(--el-text-color-primary);

  &--spaced {
    margin-top: var(--ra-space-xl);
  }
}

.chart-note,
.empty {
  margin: 0 0 var(--ra-space-sm);
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.empty {
  font-size: var(--ra-font-sm);
}

.text-positive {
  color: var(--el-color-success);
}

.text-negative {
  color: var(--el-color-danger);
}

@media (width <= 1100px) {
  .pair {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
