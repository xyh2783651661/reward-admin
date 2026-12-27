<script setup lang="ts">
import { ref, computed, onBeforeUnmount, onDeactivated } from "vue";
import dayjs from "dayjs";
import {
  estimateLogs,
  createLogExport,
  logExports,
  retryLogExport,
  removeLogExport,
  downloadLogExport,
  type LogExport
} from "@/api/logs";
import { getErrorMessage, resultData } from "@/utils/error";
import { useDownload } from "@/hooks/useDownload";
const props = defineProps<{ filters: Record<string, unknown> }>();
const visible = ref(false),
  detail = ref(false),
  busy = ref(false),
  counting = ref(false);
const estimate = ref<number>(),
  countError = ref(""),
  error = ref("");
const jobs = ref<LogExport[]>([]);
const labels = {
  queued: "排队中",
  running: "生成中",
  ready: "可下载",
  failed: "生成失败"
};
const running = computed(() =>
  jobs.value.some(j => j.state === "queued" || j.state === "running")
);
const { loading, runExport } = useDownload({ successText: "已交给浏览器保存" });
let timer: ReturnType<typeof setTimeout>,
  seq = 0,
  check = 0;
let snapshot: Record<string, unknown> = {};
async function count() {
  const id = ++check;
  estimate.value = undefined;
  countError.value = "";
  counting.value = true;
  try {
    const total = Number(
      resultData(await estimateLogs(snapshot, detail.value))
    );
    if (id === check) estimate.value = total;
  } catch (e) {
    if (id === check) countError.value = getErrorMessage(e);
  } finally {
    if (id === check) counting.value = false;
  }
}
async function refresh() {
  clearTimeout(timer);
  const id = ++seq;
  try {
    const rows = resultData(await logExports());
    if (!visible.value || id !== seq) return;
    jobs.value = [...rows].reverse();
    error.value = "";
    if (running.value) timer = setTimeout(refresh, 2500);
  } catch (e) {
    if (id === seq) error.value = getErrorMessage(e);
  }
}
function close() {
  visible.value = false;
  clearTimeout(timer);
  ++seq;
  ++check;
}
onBeforeUnmount(close);
onDeactivated(close);
function open() {
  snapshot = JSON.parse(JSON.stringify(props.filters));
  jobs.value = [];
  visible.value = true;
  error.value = "";
  void count();
  void refresh();
}
async function execute(
  action: () => Promise<{ code: number; data: unknown; msg?: string }>
) {
  if (busy.value) return;
  busy.value = true;
  clearTimeout(timer);
  ++seq;
  try {
    resultData(await action());
    await refresh();
  } catch (e) {
    error.value = getErrorMessage(e);
  } finally {
    busy.value = false;
  }
}
function download(job: LogExport) {
  return runExport(() => downloadLogExport(job), job.name);
}
</script>
<template>
  <el-button type="primary" @click="open">导出中心</el-button>
  <el-drawer
    v-model="visible"
    append-to-body
    title="导出中心"
    size="min(520px, 100%)"
    @close="close"
  >
    <section class="export-form">
      <strong>按当前筛选导出全部页</strong>
      <el-radio-group v-model="detail" :disabled="busy" @change="count">
        <el-radio-button :value="false">日志列表</el-radio-button>
        <el-radio-button :value="true">含请求明细</el-radio-button>
      </el-radio-group>
      <span v-if="countError" role="alert"
        >{{ countError }}
        <el-button link type="primary" @click="count">重试</el-button></span
      >
      <span v-else-if="counting">正在统计可导出的记录…</span>
      <span v-else
        >预计 {{ estimate?.toLocaleString() }} 条 · 每份最多
        {{ detail ? "1,000" : "20,000" }} 条，超出自动分卷打包</span
      >
      <small v-if="detail"
        >只包含仍有明细的记录。请求和响应可能含敏感信息，请妥善保管。</small
      >
      <el-button
        type="primary"
        :disabled="!estimate || running"
        :loading="busy"
        @click="execute(() => createLogExport(snapshot, detail))"
        >{{ running ? "已有任务进行中" : "后台生成文件" }}</el-button
      >
    </section>
    <div class="line">
      <strong>我的导出</strong
      ><el-button link type="primary" @click="refresh">刷新</el-button>
    </div>
    <p>关闭页面不影响生成。完成后保留 1 小时，服务重启后需重新生成。</p>
    <el-alert v-if="error" type="error" :title="error" :closable="false" />
    <el-empty
      v-if="!jobs.length && !error"
      description="暂无导出记录"
      :image-size="68"
    />
    <article v-for="job in jobs" :key="job.id">
      <div class="line">
        <b>{{ job.name }}</b
        ><el-tag
          :type="
            job.state === 'failed'
              ? 'danger'
              : job.state === 'ready'
                ? 'success'
                : 'info'
          "
          >{{ labels[job.state] }}</el-tag
        >
      </div>
      <p>
        {{ dayjs(Number(job.created)).format("HH:mm:ss") }} 创建 ·
        {{ job.done }} / {{ job.total }} 条 · {{ job.parts }} 份
      </p>
      <el-progress
        v-if="!job.expires"
        :percentage="Math.min(99, Math.floor((100 * job.done) / job.total))"
      />
      <p v-if="job.error" role="alert">{{ job.error }}</p>
      <div v-if="job.expires" class="line">
        <span>{{ dayjs(Number(job.expires)).format("HH:mm:ss") }} 到期</span>
        <div>
          <el-button
            v-if="job.state === 'ready'"
            link
            :disabled="loading"
            type="primary"
            @click="download(job)"
            >下载</el-button
          >
          <el-button
            v-else
            link
            type="primary"
            :disabled="busy || running"
            @click="execute(() => retryLogExport(job.id))"
            >重新生成</el-button
          >
          <el-popconfirm
            title="移除后将无法再次下载，确定移除？"
            @confirm="execute(() => removeLogExport(job.id))"
            ><template #reference
              ><el-button link :disabled="busy || loading"
                >移除</el-button
              ></template
            ></el-popconfirm
          >
        </div>
      </div>
    </article>
  </el-drawer>
</template>
<style scoped>
.export-form {
  display: grid;
  gap: 14px;
  padding: 16px;
  margin-bottom: 20px;
  background: var(--el-fill-color-light);
  border-radius: 10px;
}

.line {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

article {
  padding: 16px 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

p,
small,
article span {
  margin: 8px 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-regular);
}

[role="alert"] {
  color: var(--el-color-danger);
}
</style>
