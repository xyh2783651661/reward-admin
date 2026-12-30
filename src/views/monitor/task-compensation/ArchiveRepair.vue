<script setup lang="ts">
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref
} from "vue";
import { ElMessageBox } from "element-plus";
import { useRouter } from "vue-router";
import {
  getArchivePreview,
  triggerTaskCompensation,
  type ArchivePreview
} from "@/api/task";
import { getErrorMessage, resultData } from "@/utils/error";
import { message } from "@/utils/message";
import { REPAIR_CODE, repairSize } from "./runs";

const props = defineProps<{ running: boolean }>();
const emit = defineEmits<{ submitted: [] }>();
const router = useRouter();
const box = ref<HTMLElement>();
const preview = ref<ArchivePreview>();
const busy = ref(false);
const confirming = ref(false);
const error = ref("");
const gap = computed(() => repairSize(preview.value));
let sequence = 0;
let active = false;

async function refresh() {
  if (!active) return;
  const id = ++sequence;
  busy.value = true;
  error.value = "";
  try {
    const data = resultData(await getArchivePreview());
    if (id !== sequence) return;
    if (repairSize(data) == null) throw new Error("归档统计不完整，请重新核对");
    preview.value = data;
  } catch (e) {
    if (id !== sequence) return;
    error.value = getErrorMessage(e, "暂时无法核对今日归档");
    preview.value = undefined;
  } finally {
    if (id === sequence) busy.value = false;
  }
}

function start() {
  if (!active) {
    active = true;
    void refresh();
  }
}
function stop() {
  active = false;
  ++sequence;
}
onMounted(start);
onActivated(start);
onBeforeUnmount(stop);
onDeactivated(stop);

async function confirmRepair() {
  if (
    props.running ||
    busy.value ||
    confirming.value ||
    !gap.value ||
    !preview.value
  )
    return;
  const id = sequence;
  const { date, target, available } = preview.value.quota;
  confirming.value = true;
  try {
    await ElMessageBox.confirm(
      date +
        " 目标 " +
        target +
        " 张，当前可用 " +
        available +
        " 张。将向图源请求缺少的 " +
        gap.value +
        " 张，重复图会跳过。不会发送推送或上传视频。库存发生变化时自动跳过本次补偿。",
      "确认补齐今日归档",
      {
        confirmButtonText: "确认补齐",
        cancelButtonText: "取消",
        type: "warning",
        closeOnClickModal: false
      }
    );
    if (!active || id !== sequence || props.running) {
      if (active) message("库存已更新，请重新确认", { type: "warning" });
      return;
    }
    const result = resultData(
      await triggerTaskCompensation(REPAIR_CODE, {
        async: true,
        reason: "按今日可用库存补齐归档",
        expectedQuota: { date, target, available }
      })
    );
    if (!result?.success || result.status !== "EXECUTED") {
      message(result?.message || "任务未提交，请核对最近执行", {
        type: "warning"
      });
      await refresh();
    } else {
      preview.value = undefined;
      message("补齐任务已提交，请在最近补偿中核对执行结果", {
        type: "success"
      });
    }
    emit("submitted");
  } catch (e) {
    if (e === "cancel" || e === "close") return;
    preview.value = undefined;
    error.value = getErrorMessage(e, "提交结果未知，请核对执行历史后刷新库存");
    emit("submitted");
  } finally {
    confirming.value = false;
  }
}
function review() {
  box.value?.scrollIntoView({ block: "center" });
  void refresh();
}
defineExpose({ refresh, review });
</script>

<template>
  <section ref="box" class="inventory">
    <div class="heading">
      <div>
        <strong>今日图片归档</strong><span>{{ preview?.quota.date }}</span>
      </div>
      <div>
        <el-button
          link
          type="primary"
          @click="
            router.push({
              path: '/log/operation',
              query: { taskCode: REPAIR_CODE }
            })
          "
          >补齐历史</el-button
        >
        <el-button
          link
          type="primary"
          :loading="busy"
          :disabled="confirming"
          @click="refresh"
          >重新核对</el-button
        >
      </div>
    </div>
    <el-alert v-if="error" type="warning" :closable="false" :title="error" />
    <div v-else-if="preview" class="inventory-body">
      <div class="figures">
        <div>
          <span>今日目标</span><strong>{{ preview.quota.target }}</strong>
        </div>
        <div>
          <span>可用原图</span><strong>{{ preview.quota.available }}</strong>
        </div>
        <div>
          <span>还需补齐</span
          ><strong :class="gap ? 'gap' : 'ready'">{{ gap }}</strong>
        </div>
      </div>
      <div class="explain">
        <span>{{
          !preview.quota.target
            ? "今日未设置归档目标"
            : gap
              ? "只补今日缺口，不会重跑整批下载"
              : "已达到今日目标，无需补齐"
        }}</span>
        <span
          >已排除 {{ preview.unavailable }} 张不可用原图、{{
            preview.duplicates
          }}
          张重复图。按业务日期统计。</span
        >
      </div>
      <el-button
        type="primary"
        :disabled="!gap || running || busy || confirming"
        :loading="confirming"
        @click="confirmRepair"
        >{{
          running ? "任务执行中" : gap ? "补齐 " + gap + " 张" : "无需补齐"
        }}</el-button
      >
    </div>
    <span v-else>{{
      busy ? "正在核对库存…" : "已提交，请等待任务结果或重新核对库存"
    }}</span>
  </section>
</template>

<style scoped lang="scss">
.inventory {
  display: grid;
  gap: 16px;
  padding: 18px 20px;
  margin-bottom: 12px;
  font-size: 14px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border-radius: 8px;
}

.heading,
.inventory-body,
.heading > div,
.figures {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.heading span,
.figures span,
.explain span:last-child {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.figures {
  gap: 32px;
}

.figures > div,
.explain {
  display: grid;
  gap: 6px;
}

.figures strong {
  font-size: 24px;
  font-variant-numeric: tabular-nums;
}

.explain {
  flex: 1 1 270px;
  margin-inline: 12px;
  line-height: 1.5;
}

.gap {
  color: var(--el-color-warning-dark-2);
}

.ready {
  color: var(--el-color-success-dark-2);
}

@media (width <= 760px) {
  .inventory-body,
  .figures {
    gap: 12px;
    width: 100%;
  }

  .explain {
    margin: 0;
  }
}
</style>
