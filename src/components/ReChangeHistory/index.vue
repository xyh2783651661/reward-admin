<script setup lang="ts">
import { ref } from "vue";
import { getSystemLogsList } from "@/api/system";
import { getErrorMessage, resultData } from "@/utils/error";
import dayjs from "dayjs";

type ResourceType = "SYSTEM_CONFIG" | "ROLE_MENU";
const visible = ref(false);
const title = ref("");
const busy = ref(false);
const error = ref("");
const entries = ref<Record<string, any>[]>([]);
const current = ref(1);
const total = ref(0);
const size = 10;
let resource: { resourceType: ResourceType; resourceId: string };
let sequence = 0;

async function load(page: number) {
  const request = ++sequence;
  current.value = page;
  busy.value = true;
  error.value = "";
  entries.value = [];
  try {
    const data = resultData(
      await getSystemLogsList({
        ...resource,
        current: page,
        size,
        compact: true
      })
    );
    if (request !== sequence) return;
    entries.value = data.records;
    total.value = data.total;
  } catch (e) {
    if (request === sequence)
      error.value = getErrorMessage(e, "操作记录加载失败");
  } finally {
    if (request === sequence) busy.value = false;
  }
}

function open(resourceType: ResourceType, id: string | number, label: string) {
  if (id == null || String(id).trim() === "") return;
  resource = { resourceType, resourceId: String(id) };
  title.value =
    (resourceType === "SYSTEM_CONFIG" ? "配置变更" : "授权变更") +
    " · " +
    label;
  visible.value = true;
  total.value = 0;
  load(1);
}
defineExpose({ open });
</script>

<template>
  <el-drawer
    v-model="visible"
    append-to-body
    size="min(480px, 100vw)"
    :title="title"
    destroy-on-close
  >
    <p class="pb-5 text-sm text-[var(--el-text-color-secondary)]">
      只显示本次升级后的操作记录，保留时间与访问日志一致。记录不含配置值。
    </p>
    <div v-loading="busy" class="min-h-32">
      <el-result v-if="error" icon="warning" :title="error">
        <template #extra
          ><el-button @click="load(current)">重试</el-button></template
        >
      </el-result>
      <el-empty
        v-else-if="!busy && !entries.length"
        description="暂无操作记录"
      />
      <el-timeline v-else class="pl-2!">
        <el-timeline-item
          v-for="row in entries"
          :key="row.id"
          :timestamp="
            row.createdTime
              ? dayjs(row.createdTime).format('YYYY-MM-DD HH:mm:ss')
              : '时间未知'
          "
          placement="top"
          :type="row.success ? 'success' : 'danger'"
        >
          <div class="flex flex-wrap items-center gap-2">
            <b>{{ row.description || row.action }}</b>
            <el-tag size="small" :type="row.success ? 'success' : 'danger'">{{
              row.success ? "成功" : "失败"
            }}</el-tag>
          </div>
          <p class="mt-1 break-all">
            操作人 {{ row.operatorName || row.operatorId || "未记录" }}
          </p>
          <p
            v-if="row.traceId"
            class="mt-1 text-xs break-all text-[var(--el-text-color-secondary)]"
          >
            追踪号 {{ row.traceId }}
          </p>
        </el-timeline-item>
      </el-timeline>
    </div>
    <el-pagination
      v-if="total > size && !error"
      :disabled="busy"
      :current-page="current"
      :page-size="size"
      :total="total"
      layout="total,prev,pager,next"
      :pager-count="5"
      @current-change="load"
    />
  </el-drawer>
</template>
