<script setup lang="ts">
import { RA_DRAWER_WIDTH } from "@/constants";
import { computed, ref } from "vue";
import { useRuleVersion } from "../utils/useRuleVersion";

defineOptions({
  name: "RewardRuleVersionPanel"
});

const {
  visible,
  ready,
  loading,
  saving,
  simulating,
  publishing,
  baseVersionNo,
  draftRevision,
  rules,
  visibleRules,
  enabledCount,
  pendingKeys,
  hasChanges,
  dirty,
  canPublish,
  versions,
  selectedVersion,
  simulation,
  staleSimulation,
  endDate,
  note,
  filter,
  open,
  close,
  loadDraft,
  loadVersions,
  openVersion,
  saveDraft,
  discardDraft,
  runSimulation,
  publish,
  onParamChange,
  onRuleChange
} = useRuleVersion();

const tab = ref("draft");

const currentVersionLabel = computed(() =>
  baseVersionNo.value
    ? `V${baseVersionNo.value}`
    : "未版本化（reward_config 当前值）"
);

const kindMeta: Record<string, { label: string; type: string }> = {
  ADDED: { label: "新增", type: "success" },
  REMOVED: { label: "删除", type: "danger" },
  VALUE: { label: "金额", type: "warning" },
  STATUS: { label: "启停", type: "info" },
  PARAM: { label: "阈值", type: "primary" },
  DESCRIPTION: { label: "说明", type: "info" },
  CATEGORY: { label: "分类", type: "info" }
};

function fmt(value: number | null | undefined) {
  if (value === null || value === undefined) return "-";
  return Number(value).toLocaleString("zh-CN");
}

function deltaClass(value: number) {
  if (value > 0) return "text-[var(--el-color-danger)]";
  if (value < 0) return "text-[var(--el-color-success)]";
  return "text-[var(--el-text-color-secondary)]";
}

async function handleSimulate() {
  await runSimulation();
  if (simulation.value) {
    tab.value = "simulation";
  }
}

async function handlePublish() {
  await publish();
}

function refreshVersions() {
  void loadVersions();
}

defineExpose({
  open,
  close,
  filter,
  tab,
  handleSimulate,
  handlePublish,
  refreshVersions
});
</script>

<template>
  <el-drawer
    v-model="visible"
    title="规则版本与半年试算"
    :size="RA_DRAWER_WIDTH.wide"
    :close-on-click-modal="false"
  >
    <el-skeleton v-if="loading" :rows="6" animated />
    <el-alert
      v-else-if="!ready"
      type="error"
      :closable="false"
      title="无法确认当前版本，请重新读取"
    >
      <el-button @click="loadDraft">重试</el-button>
    </el-alert>
    <div v-else class="flex flex-col gap-3">
      <el-alert type="info" :closable="false" show-icon>
        <template #title>
          当前生效版本 {{ currentVersionLabel }} · 已启用 {{ enabledCount }}/{{
            rules.length
          }}
          条 ·
          {{ draftRevision ? "草稿修订 #" + draftRevision : "尚未保存草稿" }}
        </template>
        <div class="text-xs leading-5">
          保存草稿 → 半年试算 → 核对差异 →
          正式发布。草稿和试算均不影响线上计算。
          <strong>{{
            dirty
              ? "有未保存的修改"
              : staleSimulation
                ? "草稿已更新，请重新试算"
                : canPublish
                  ? "试算通过，可正式发布"
                  : simulation?.identicalRules
                    ? "规则与生效版本相同，无需发布"
                    : "发布需要有效试算凭据和可比样本"
          }}</strong>
          每次正式发布自动生成新的不可变版本号，历史结果仍指向它当时使用的版本。
        </div>
      </el-alert>

      <el-tabs v-model="tab">
        <!-- ------------------------------------------------ 草稿编辑 -->
        <el-tab-pane label="草稿编辑" name="draft">
          <div class="flex flex-wrap items-center gap-2 mb-3">
            <el-input
              v-model="filter.keyword"
              placeholder="按规则键/说明筛选"
              clearable
              class="!w-56"
            />
            <el-button
              v-perms="'config:reward:edit'"
              type="primary"
              :loading="saving"
              :disabled="!dirty"
              @click="saveDraft()"
            >
              保存草稿
            </el-button>
            <el-button
              v-perms="'config:reward:edit'"
              :disabled="!dirty && !hasChanges"
              @click="discardDraft()"
            >
              废弃草稿
            </el-button>
            <el-date-picker
              v-model="endDate"
              type="date"
              placeholder="试算截止日（默认今天）"
              value-format="YYYY-MM-DD"
              :disabled-date="(date: Date) => date.getTime() > Date.now()"
              class="!w-48"
            />
            <el-button
              v-perms="'config:reward:simulate'"
              type="warning"
              :loading="simulating"
              @click="handleSimulate()"
            >
              一键半年试算
            </el-button>
            <el-tooltip
              :disabled="canPublish"
              content="需先完成试算取得凭据；试算后再编辑会作废结果并需重新试算"
            >
              <span>
                <el-button
                  v-perms="'config:reward:publish'"
                  type="danger"
                  :loading="publishing"
                  :disabled="!canPublish"
                  @click="handlePublish()"
                >
                  正式发布
                </el-button>
              </span>
            </el-tooltip>
            <el-input
              v-model="note"
              placeholder="发布说明（写入版本记录）"
              clearable
              class="!w-64"
            />
          </div>

          <el-alert
            v-if="staleSimulation"
            type="warning"
            :closable="false"
            show-icon
            class="mb-2"
            title="规则已改动，之前的试算结果已失效，请重新试算后再发布。"
          />

          <el-table
            v-loading="loading"
            :data="visibleRules"
            size="small"
            border
            max-height="calc(100vh - 320px)"
            row-key="rewardKey"
          >
            <el-table-column label="规则键" min-width="260">
              <template #default="{ row }">
                <span>{{ row.rewardKey }}</span>
                <el-tag
                  v-if="pendingKeys.has(row.rewardKey)"
                  size="small"
                  type="warning"
                  class="ml-1"
                >
                  待发布
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="rewardType" label="分类" width="90" />
            <el-table-column label="金额" width="140">
              <template #default="{ row }">
                <el-input-number
                  v-model="row.rewardValue"
                  :min="0"
                  :max="10000"
                  :step="1"
                  size="small"
                  controls-position="right"
                  class="!w-full"
                  @change="onRuleChange"
                />
              </template>
            </el-table-column>
            <el-table-column label="阈值参数" min-width="260">
              <template #default="{ row }">
                <div v-if="row.params.length" class="flex flex-col gap-1">
                  <div
                    v-for="param in row.params"
                    :key="param.name"
                    class="flex items-center gap-2"
                  >
                    <span
                      class="text-xs text-[var(--el-text-color-secondary)] w-24 shrink-0"
                      :title="param.hint"
                    >
                      {{ param.label }}
                    </span>
                    <el-input-number
                      v-model="param.value"
                      :min="param.min"
                      :max="param.max"
                      :step="param.type === 'int' ? 1 : 0.05"
                      :precision="param.type === 'int' ? 0 : 2"
                      size="small"
                      controls-position="right"
                      placeholder="默认"
                      class="!w-32"
                      @change="onParamChange"
                    />
                  </div>
                </div>
                <span
                  v-else
                  class="text-xs text-[var(--el-text-color-secondary)]"
                >
                  无参数（固定档位）
                </span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }">
                <el-switch
                  v-model="row.status"
                  :active-value="1"
                  :inactive-value="0"
                  active-text="启用"
                  inactive-text="停用"
                  inline-prompt
                  @change="onRuleChange"
                />
              </template>
            </el-table-column>
            <el-table-column label="说明" min-width="180">
              <template #default="{ row }">
                <el-input
                  v-model="row.description"
                  size="small"
                  clearable
                  @change="onRuleChange"
                />
              </template>
            </el-table-column>
            <el-table-column label="条件原文" min-width="180">
              <template #default="{ row }">
                <el-input
                  v-if="!row.isJsonCondition"
                  v-model="row.plainCondition"
                  size="small"
                  placeholder="纯文本条件（历史数据）"
                  @change="onRuleChange"
                />
                <span
                  v-else
                  class="text-xs text-[var(--el-text-color-secondary)]"
                >
                  由阈值参数生成
                </span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- ------------------------------------------------ 版本历史 -->
        <el-tab-pane label="版本历史" name="versions">
          <el-table
            :data="versions"
            size="small"
            border
            max-height="calc(100vh - 360px)"
            @row-click="(row: any) => openVersion(row.versionNo)"
          >
            <el-table-column label="版本" width="100">
              <template #default="{ row }">
                <span class="font-medium">V{{ row.versionNo ?? "-" }}</span>
                <el-tag
                  v-if="row.active"
                  type="success"
                  size="small"
                  class="ml-1"
                >
                  生效
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="基准" width="90">
              <template #default="{ row }">
                {{ row.baseVersionNo ? `V${row.baseVersionNo}` : "-" }}
              </template>
            </el-table-column>
            <el-table-column
              prop="changeSummary"
              label="变更"
              min-width="220"
            />
            <el-table-column label="规则" width="110">
              <template #default="{ row }">
                {{ row.enabledCount }}/{{ row.ruleCount }} 启用
              </template>
            </el-table-column>
            <el-table-column label="发布人" width="100">
              <template #default="{ row }">
                {{ row.publishedBy ?? "-" }}
              </template>
            </el-table-column>
            <el-table-column label="发布时间" width="180">
              <template #default="{ row }">
                {{ row.publishedTime ?? "-" }}
              </template>
            </el-table-column>
            <el-table-column prop="note" label="说明" min-width="180" />
            <el-table-column label="操作" width="100" fixed="right">
              <template #default="{ row }">
                <el-button
                  link
                  type="primary"
                  @click.stop="openVersion(row.versionNo)"
                >
                  查看差异
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <el-card v-if="selectedVersion" class="mt-3" shadow="never">
            <template #header>
              <div class="flex items-center justify-between">
                <span>
                  V{{ selectedVersion.versionNo }} 相对
                  {{
                    selectedVersion.baseVersionNo
                      ? `V${selectedVersion.baseVersionNo}`
                      : "初始"
                  }}
                  的差异
                </span>
                <el-tag size="small" type="info">
                  {{ selectedVersion.changeSummary }}
                </el-tag>
              </div>
            </template>
            <el-table
              :data="selectedVersion.diff"
              size="small"
              max-height="320"
            >
              <el-table-column label="类型" width="90">
                <template #default="{ row }">
                  <el-tag
                    size="small"
                    :type="(kindMeta[row.kind]?.type as any) ?? 'info'"
                  >
                    {{ kindMeta[row.kind]?.label ?? row.kind }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column
                prop="rewardKey"
                label="规则键"
                min-width="220"
              />
              <el-table-column prop="field" label="字段" width="140" />
              <el-table-column prop="from" label="原值" min-width="140" />
              <el-table-column prop="to" label="新值" min-width="140" />
            </el-table>
            <el-empty
              v-if="!selectedVersion.diff?.length"
              description="该版本没有相对基准的差异（初始版本）"
              :image-size="60"
            />
          </el-card>
        </el-tab-pane>

        <!-- ------------------------------------------------ 试算结果 -->
        <el-tab-pane label="试算结果" name="simulation">
          <el-empty
            v-if="!simulation"
            description="尚未试算。试算只读：不会写考试、奖励、归档或事件。"
          >
            <el-button
              v-perms="'config:reward:simulate'"
              type="warning"
              :loading="simulating"
              @click="handleSimulate()"
            >
              一键半年试算
            </el-button>
          </el-empty>

          <template v-else>
            <el-alert
              v-if="staleSimulation"
              type="warning"
              :closable="false"
              show-icon
              class="mb-2"
              title="规则已改动，本次试算结果已失效，请重新试算。"
            />
            <el-alert
              v-if="simulation.examCount === 0"
              type="error"
              :closable="false"
              show-icon
              class="mb-2"
              title="窗口内没有可比考试：本次未签发试算凭据，不能发布。请调整截止日或学段后重试。"
            />
            <div class="text-xs text-[var(--el-text-color-secondary)] mb-2">
              窗口 {{ simulation.from }} ~ {{ simulation.to }} · 覆盖
              {{ simulation.examCount }} 场 / {{ simulation.userCount }} 人 ·
              候选：{{ simulation.candidateSummary }} · 生成于
              {{ simulation.generatedAt }}
            </div>

            <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
              <el-card shadow="never">
                <div class="text-xs text-[var(--el-text-color-secondary)]">
                  现行预计总额
                </div>
                <div class="text-xl font-semibold">
                  {{ fmt(simulation.totalCurrent) }}
                </div>
              </el-card>
              <el-card shadow="never">
                <div class="text-xs text-[var(--el-text-color-secondary)]">
                  候选预计总额
                </div>
                <div class="text-xl font-semibold">
                  {{ fmt(simulation.totalCandidate) }}
                </div>
              </el-card>
              <el-card shadow="never">
                <div class="text-xs text-[var(--el-text-color-secondary)]">
                  净增（候选-现行）
                </div>
                <div
                  class="text-xl font-semibold"
                  :class="deltaClass(simulation.delta)"
                >
                  {{ simulation.delta >= 0 ? "+" : ""
                  }}{{ fmt(simulation.delta) }}
                </div>
              </el-card>
              <el-card shadow="never">
                <div class="text-xs text-[var(--el-text-color-secondary)]">
                  场次变化（增/平/减）
                </div>
                <div class="text-xl font-semibold">
                  <span class="text-[var(--el-color-danger)]">{{
                    simulation.increased
                  }}</span>
                  /
                  <span>{{ simulation.unchanged }}</span>
                  /
                  <span class="text-[var(--el-color-success)]">{{
                    simulation.decreased
                  }}</span>
                </div>
              </el-card>
            </div>

            <el-descriptions :column="4" size="small" border class="mb-3">
              <el-descriptions-item label="场均（现行/候选）">
                {{ simulation.avgCurrent }} / {{ simulation.avgCandidate }}
              </el-descriptions-item>
              <el-descriptions-item label="中位数（现行/候选）">
                {{ simulation.medianCurrent }} /
                {{ simulation.medianCandidate }}
              </el-descriptions-item>
              <el-descriptions-item label="P90（现行/候选）">
                {{ simulation.p90Current }} / {{ simulation.p90Candidate }}
              </el-descriptions-item>
              <el-descriptions-item label="零奖励场次（现行/候选）">
                {{ simulation.zeroCountCurrent }} /
                {{ simulation.zeroCountCandidate }}
              </el-descriptions-item>
              <el-descriptions-item label="历史实际金额（仅参考）" :span="2">
                {{ fmt(simulation.historicalActual) }}
                （{{ simulation.historicalActualCount }} 场，不参与差额）
              </el-descriptions-item>
              <el-descriptions-item label="规则是否一致" :span="2">
                <el-tag
                  v-if="simulation.identicalRules"
                  type="success"
                  size="small"
                >
                  一致（差额应为 0）
                </el-tag>
                <el-tag v-else type="warning" size="small">存在变更</el-tag>
              </el-descriptions-item>
            </el-descriptions>

            <div class="grid grid-cols-1 xl:grid-cols-2 gap-3">
              <el-card shadow="never">
                <template #header>月度分布</template>
                <el-table
                  :data="simulation.monthly"
                  size="small"
                  max-height="260"
                >
                  <el-table-column prop="month" label="月份" width="100" />
                  <el-table-column prop="examCount" label="场次" width="70" />
                  <el-table-column label="现行" width="110">
                    <template #default="{ row }">{{
                      fmt(row.totalCurrent)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="候选" width="110">
                    <template #default="{ row }">{{
                      fmt(row.totalCandidate)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="差额">
                    <template #default="{ row }">
                      <span :class="deltaClass(row.delta)">
                        {{ row.delta >= 0 ? "+" : "" }}{{ fmt(row.delta) }}
                      </span>
                    </template>
                  </el-table-column>
                </el-table>
              </el-card>

              <el-card shadow="never">
                <template #header>逐条规则命中与金额影响</template>
                <el-table
                  :data="simulation.rules"
                  size="small"
                  max-height="260"
                >
                  <el-table-column
                    prop="rewardKey"
                    label="规则键"
                    min-width="200"
                  />
                  <el-table-column label="命中（现行→候选）" width="150">
                    <template #default="{ row }">
                      {{ row.hitCountCurrent }} → {{ row.hitCountCandidate }}
                    </template>
                  </el-table-column>
                  <el-table-column label="金额（现行→候选）" width="170">
                    <template #default="{ row }">
                      {{ fmt(row.amountCurrent) }} →
                      {{ fmt(row.amountCandidate) }}
                    </template>
                  </el-table-column>
                  <el-table-column label="差额" width="110">
                    <template #default="{ row }">
                      <span :class="deltaClass(row.delta)">
                        {{ row.delta >= 0 ? "+" : "" }}{{ fmt(row.delta) }}
                      </span>
                    </template>
                  </el-table-column>
                </el-table>
              </el-card>
            </div>

            <el-card shadow="never" class="mt-3">
              <template #header>口径说明</template>
              <ul
                class="text-xs leading-6 text-[var(--el-text-color-regular)] list-disc pl-4"
              >
                <li v-for="(item, index) in simulation.notes" :key="index">
                  {{ item }}
                </li>
              </ul>
            </el-card>
          </template>
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-drawer>
</template>
