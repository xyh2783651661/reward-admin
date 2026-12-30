<script setup lang="ts">
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref
} from "vue";
import { useRouter } from "vue-router";
import dayjs from "dayjs";
import {
  getCompensationRuns,
  type CompensationRun,
  type TaskMetadata
} from "@/api/task";
import { resultData, getErrorMessage } from "@/utils/error";
import { isRunning, runLabel, DAILY_CODE, REPAIR_CODE } from "./runs";
const props = defineProps<{ tasks: TaskMetadata[] }>();
const router = useRouter();
const emit = defineEmits<{ inventoryChanged: [] }>();
let inventoryVersion = "";
const list = ref<CompensationRun[]>([]);
const expanded = ref(false),
  busy = ref(false),
  error = ref("");
const active = computed(() => list.value.filter(r => !r.ended).length);
const rows = computed(() =>
  expanded.value ? list.value : list.value.slice(0, Math.max(active.value, 3))
);
let timer: ReturnType<typeof setTimeout>,
  seq = 0,
  shown = false;
async function refresh() {
  if (!shown) return;
  clearTimeout(timer);
  const id = ++seq;
  busy.value = true;
  try {
    const data = resultData(await getCompensationRuns());
    if (id !== seq) return;
    if (!Array.isArray(data)) throw new Error("最近执行记录不可用");
    list.value = data;
    const latest = data.find(
      row => row.ended && [REPAIR_CODE, DAILY_CODE].includes(row.code)
    );
    if (latest && latest.id !== inventoryVersion) {
      inventoryVersion = latest.id;
      emit("inventoryChanged");
    }
    error.value = "";
  } catch (e) {
    if (id === seq) error.value = getErrorMessage(e, "最近执行记录不可用");
  } finally {
    if (id === seq) {
      busy.value = false;
      if (active.value && !error.value) timer = setTimeout(refresh, 3000);
    }
  }
}
function start() {
  if (shown) return;
  shown = true;
  void refresh();
}
function stop() {
  shown = false;
  clearTimeout(timer);
  ++seq;
}
onMounted(start);
onActivated(start);
onDeactivated(stop);
onBeforeUnmount(stop);
defineExpose({
  refresh,
  running: (code: string) => isRunning(list.value, code)
});
</script>
<template>
  <section class="runs">
    <div class="row">
      <b>最近补偿</b>
      <el-button
        link
        type="primary"
        @click="
          router.push({
            path: '/log/operation',
            query: { triggerType: 'MANUAL' }
          })
        "
        >手动执行历史</el-button
      >
      <el-button
        link
        type="primary"
        @click="
          router.push({
            path: '/log/operation',
            query: { triggerType: 'RETRY' }
          })
        "
        >重试历史</el-button
      ><span v-if="active">{{ active }} 项进行中</span>
      <span v-else>本次启动后保留最近 20 条，历史仅含已写入任务日志的执行</span>
      <el-button link type="primary" :loading="busy" @click="refresh"
        >刷新结果</el-button
      >
    </div>
    <el-alert v-if="error" type="warning" :title="error" :closable="false" />
    <div v-for="run in rows" :key="run.id" class="row run">
      <span>{{ dayjs(Number(run.started)).format("MM-DD HH:mm:ss") }}</span>
      <strong>{{
        props.tasks.find(t => t.code === run.code)?.name || run.code
      }}</strong>
      <el-tag
        :type="
          !run.ended
            ? 'info'
            : run.status === 'SKIPPED'
              ? 'info'
              : run.status === 'SUCCESS'
                ? 'success'
                : run.status === 'PARTIAL_SUCCESS'
                  ? 'warning'
                  : 'danger'
        "
        >{{ runLabel(run) }}</el-tag
      >
      <span v-if="run.ended"
        >{{
          ((Number(run.ended) - Number(run.started)) / 1000).toFixed(1)
        }}
        秒</span
      >
      <span v-if="run.steps"
        >{{ run.steps }} 步 · {{ run.failedSteps }} 步失败</span
      >
      <el-button
        v-if="run.ended && run.executionId"
        link
        type="primary"
        @click="
          router.push({
            path: '/log/operation',
            query: { executionId: run.executionId }
          })
        "
        >{{ run.failedSteps ? "查看失败步骤" : "查看本次日志" }}</el-button
      >
    </div>
    <el-button v-if="list.length > 3" link @click="expanded = !expanded">{{
      expanded ? "收起" : "查看全部 " + list.length + " 条"
    }}</el-button>
  </section>
</template>
<style scoped>
.runs {
  padding: 14px 18px;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: var(--el-bg-color);
  border-radius: 8px;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
  line-height: 1.5;
}

.run {
  padding: 9px 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

.row:first-child {
  margin-bottom: 8px;
}

b,
strong {
  color: var(--el-text-color-primary);
}

b {
  font-size: 15px;
}

.row button {
  margin-left: auto;
}
</style>
