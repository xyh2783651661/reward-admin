<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useUserStoreHook } from "@/store/modules/user";
import { resultData } from "@/utils/error";
import { healthSummary } from "./overview";
import { message } from "@/utils/message";
import { navigateTo as navigate } from "@/utils/navigation";
import {
  getWorkbenchActivities,
  getWorkbenchHealthOverview,
  getWorkbenchSummary,
  getWorkbenchTodos,
  getWorkbenchTrends
} from "@/api/workbench";
import type {
  WorkbenchActivityItem,
  WorkbenchHealthData,
  WorkbenchSummaryData,
  WorkbenchTodoItem,
  WorkbenchTrendData,
  WorkbenchTrendRange
} from "@/api/workbench";
import ActivityPanel from "./components/ActivityPanel.vue";
import HealthPanel from "./components/HealthPanel.vue";
import MetricCards from "./components/MetricCards.vue";
import QuickEntries from "./components/QuickEntries.vue";
import FollowUp from "./components/FollowUp.vue";
import TodoPanel from "./components/TodoPanel.vue";
import TrendPanel from "./components/TrendPanel.vue";
import WelcomeHero from "./components/WelcomeHero.vue";

defineOptions({ name: "Welcome" });

type ModuleKey = "summary" | "health" | "todos" | "activities" | "trend";

const emptySummary: WorkbenchSummaryData = {
  headline: { title: "", description: "", updatedAt: "" },
  focusItems: [],
  summaryCards: [],
  quickEntries: []
};
const emptyTrend: WorkbenchTrendData = {
  range: "7d",
  categories: [],
  rewardIssued: [],
  aiCallCount: [],
  taskExecutions: []
};
const emptyHealth: WorkbenchHealthData = { generatedAt: "", lights: [] };

const router = useRouter();
const userStore = useUserStoreHook();
const activeRange = ref<WorkbenchTrendRange>("7d");
const summary = ref<WorkbenchSummaryData>(emptySummary);
const trendData = ref<WorkbenchTrendData>(emptyTrend);
const health = ref<WorkbenchHealthData>(emptyHealth);
const followUp = ref<InstanceType<typeof FollowUp>>();
const todoList = ref<WorkbenchTodoItem[]>([]);
const activityList = ref<WorkbenchActivityItem[]>([]);
const refreshing = ref(false);
const loading = ref<Record<ModuleKey, boolean>>({
  summary: true,
  health: true,
  todos: true,
  activities: true,
  trend: true
});
const errors = ref<Record<ModuleKey, string>>({
  summary: "",
  health: "",
  todos: "",
  activities: "",
  trend: ""
});
const requestIds: Record<ModuleKey, number> = {
  summary: 0,
  health: 0,
  todos: 0,
  activities: 0,
  trend: 0
};
const labels: Record<ModuleKey, string> = {
  summary: "概览数据",
  health: "运行状态",
  todos: "待办事项",
  activities: "最近动态",
  trend: "趋势数据"
};

const displayName = computed(
  () => userStore.nickname || userStore.username || "管理员"
);
const greeting = computed(() => {
  const hour = dayjs().hour();
  if (hour < 6) return "凌晨好";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
});
const headline = computed(
  () => summary.value.headline ?? emptySummary.headline
);
const summaryCards = computed(() =>
  (summary.value.summaryCards ?? []).map(card => ({
    ...card,
    path: card.drillPath || card.path
  }))
);
const quickEntries = computed(() => summary.value.quickEntries ?? []);
const focusItems = computed(() => summary.value.focusItems ?? []);
const healthLights = computed(() => health.value.lights ?? []);
const overall = computed(() =>
  healthSummary(healthLights.value, loading.value.health, errors.value.health)
);
const failed = computed(() =>
  (Object.keys(errors.value) as ModuleKey[]).filter(key => errors.value[key])
);
const updatedAtText = computed(() =>
  errors.value.summary ? "" : headline.value.updatedAt || ""
);
function navigateTo(path?: string) {
  navigate(router, path);
}

async function loadSection<T>(
  key: ModuleKey,
  request: () => Promise<{ code: number; success?: boolean; data: T }>,
  save: (data: T) => void
) {
  const id = ++requestIds[key];
  loading.value[key] = true;
  try {
    const value = resultData(await request());
    if (value == null) throw new Error("缺少数据");
    if (id !== requestIds[key]) return;
    save(value);
    errors.value[key] = "";
  } catch {
    if (id === requestIds[key]) errors.value[key] = labels[key] + "加载失败";
  } finally {
    if (id === requestIds[key]) loading.value[key] = false;
  }
}

function loadTrend(range = activeRange.value) {
  return loadSection(
    "trend",
    () => getWorkbenchTrends(range),
    value => {
      trendData.value = value;
    }
  );
}

const sections = {
  summary: () =>
    loadSection("summary", getWorkbenchSummary, value => {
      summary.value = value;
    }),
  health: () =>
    loadSection("health", getWorkbenchHealthOverview, value => {
      health.value = value;
    }),
  todos: () =>
    loadSection("todos", getWorkbenchTodos, value => {
      todoList.value = value;
    }),
  activities: () =>
    loadSection("activities", getWorkbenchActivities, value => {
      activityList.value = value;
    }),
  trend: () => loadTrend()
};
async function loadWorkbench(
  showFeedback = false,
  keys = Object.keys(sections) as ModuleKey[]
) {
  if (refreshing.value) return;
  refreshing.value = true;
  if (showFeedback && keys.includes("todos")) followUp.value?.refresh();
  try {
    await Promise.all(keys.map(key => sections[key]()));
    if (
      showFeedback &&
      !failed.value.length &&
      !Object.values(loading.value).some(Boolean)
    ) {
      message("工作台已刷新", { type: "success" });
    }
  } finally {
    refreshing.value = false;
  }
}
function reloadActivity() {
  void sections.activities();
}
function handleRangeChange(range: WorkbenchTrendRange) {
  activeRange.value = range;
  void loadTrend(range);
}

onMounted(() => void loadWorkbench());
</script>

<template>
  <main class="workbench">
    <WelcomeHero
      :greeting="greeting"
      :display-name="displayName"
      :headline="errors.summary ? emptySummary.headline : headline"
      :focus-items="errors.summary ? [] : focusItems"
      :status="overall.status"
      :status-text="overall.text"
      :updated-at="updatedAtText"
      :refreshing="refreshing"
      @refresh="loadWorkbench(true)"
    />

    <el-alert
      v-if="failed.length"
      :title="failed.map(key => labels[key]).join('、') + '暂不可用'"
      type="warning"
      show-icon
      :closable="false"
    >
      <el-button
        size="small"
        :loading="refreshing"
        @click="loadWorkbench(true, failed)"
        >仅重试失败项</el-button
      >
    </el-alert>

    <FollowUp
      v-if="userStore.roles.includes('admin')"
      ref="followUp"
      @changed="reloadActivity"
    />
    <MetricCards
      :cards="summaryCards"
      :loading="loading.summary"
      :error="errors.summary"
      @navigate="navigateTo"
      @retry="sections.summary"
    />

    <div class="workbench__grid">
      <div class="workbench__main">
        <QuickEntries
          :entries="errors.summary ? [] : quickEntries"
          :loading="loading.summary"
          @navigate="navigateTo"
        />
        <TrendPanel
          class="workbench__trend"
          :data="trendData"
          :range="activeRange"
          :loading="loading.trend"
          :error="errors.trend"
          @update:range="handleRangeChange"
          @retry="loadTrend()"
        />
        <ActivityPanel
          class="workbench__activities"
          :activities="activityList"
          :loading="loading.activities"
          :error="errors.activities"
          @navigate="navigateTo"
          @retry="sections.activities"
        />
      </div>

      <aside class="workbench__side">
        <HealthPanel
          :lights="healthLights"
          :updated-at="health.generatedAt"
          :loading="loading.health"
          :error="errors.health"
          @navigate="navigateTo"
          @retry="sections.health"
        />
        <TodoPanel
          :todos="todoList"
          :loading="loading.todos"
          :error="errors.todos"
          @navigate="navigateTo"
          @retry="sections.todos"
        />
      </aside>
    </div>
  </main>
</template>

<style scoped lang="scss">
.workbench {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
  padding: 20px 24px 28px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color-page);
}

.workbench__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 30%);
  gap: 16px;
  align-items: start;
}

.workbench__main,
.workbench__side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

@media (width <= 1050px) {
  .workbench__grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .workbench__main,
  .workbench__side {
    display: contents;
  }

  .workbench__trend {
    order: 2;
  }

  .workbench__activities {
    order: 3;
  }
}

@media (width <= 640px) {
  .workbench {
    padding: 12px;
  }
}
</style>
