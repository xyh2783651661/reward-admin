<script setup lang="ts">
import { ref } from "vue";
import { getTraceDetail } from "@/api/logs";
import { getErrorMessage, resultData } from "@/utils/error";
import { DetailSection } from "@/components/ReDetail";
import { traceGroups } from "./diagnostics";

const props = defineProps<{ traceId: string }>();
const expanded = ref(false);
const loading = ref(false);
const error = ref("");
const groups = ref<ReturnType<typeof traceGroups>>();
const showAll = ref<string[]>([]);

async function load() {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  groups.value = undefined;
  showAll.value = [];
  const id = props.traceId;
  try {
    const data = resultData(await getTraceDetail(id));
    groups.value = traceGroups(data, id);
  } catch (e) {
    error.value = getErrorMessage(e, "链路加载失败");
  } finally {
    loading.value = false;
  }
}

function toggle() {
  expanded.value = !expanded.value;
  if (expanded.value && !groups.value) load();
}
</script>
<template>
  <DetailSection
    title="同一链路"
    :description="
      groups ? groups.reduce((n, g) => n + g.rows.length, 0) + ' 条记录' : ''
    "
  >
    <template #extra>
      <el-button
        v-if="expanded && groups"
        link
        type="primary"
        :loading="loading"
        @click="load"
        >刷新</el-button
      >
      <el-button
        link
        type="primary"
        :aria-expanded="expanded"
        @click="toggle"
        >{{ expanded ? "收起" : "查看链路" }}</el-button
      >
    </template>
    <div class="trace-content">
      <span v-if="!expanded"
        >按追踪号查询关联请求、任务、AI 调用、内容抓取和晨报。</span
      >
      <span v-else-if="loading" role="status">正在查询关联记录…</span>
      <div v-else-if="error" role="alert">
        {{ error }}
        <el-button link type="primary" @click="load">重试</el-button>
      </div>
      <span v-else-if="!groups?.length">没有找到关联记录</span>
      <div v-else class="trace-grid">
        <section v-for="g in groups" :key="g.key">
          <strong>{{ g.title }} · {{ g.rows.length }}</strong>
          <div
            v-for="(row, i) in showAll.includes(g.key)
              ? g.rows
              : g.rows.slice(0, 4)"
            :key="i"
            class="trace-row"
          >
            <span
              >{{ row.name }}<small v-if="row.info">{{ row.info }}</small></span
            >
            <el-tag
              :type="
                row.failed
                  ? 'danger'
                  : row.status === '成功'
                    ? 'success'
                    : 'info'
              "
              size="small"
              >{{ row.status }}</el-tag
            >
          </div>
          <el-button
            v-if="g.rows.length > 4 && !showAll.includes(g.key)"
            link
            type="primary"
            @click="showAll.push(g.key)"
            >展开其余 {{ g.rows.length - 4 }} 条</el-button
          >
        </section>
      </div>
    </div>
  </DetailSection>
</template>
<style scoped>
.trace-content {
  font-size: 14px;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

.trace-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
  gap: 16px;
}

.trace-grid section {
  padding: 12px 14px;
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-md);
}

.trace-grid strong {
  color: var(--el-text-color-primary);
}

.trace-row {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
}

.trace-row + .trace-row {
  border-top: 1px solid var(--el-border-color-lighter);
}

.trace-row small {
  display: block;
  color: var(--el-text-color-secondary);
}
</style>
