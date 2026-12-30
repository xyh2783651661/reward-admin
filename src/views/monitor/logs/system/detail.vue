<script setup lang="ts">
import ReStatusTag from "@/components/ReStatusTag/index.vue";
import { computed, ref, watch } from "vue";
import { hasPerms } from "@/utils/auth";
import { canLookupTrace, payloadTabs, type Payload } from "./diagnostics";
import TracePanel from "./TracePanel.vue";
import { useRouter } from "vue-router";
import ReJsonField from "@/components/ReJsonField/index.vue";
import {
  DetailFields,
  DetailHeader,
  DetailPage,
  DetailSection,
  DetailSummary,
  type DetailFieldItem,
  type DetailSummaryItem
} from "@/components/ReDetail";

defineOptions({ name: "SystemLogDetail" });

const router = useRouter();
const emit = defineEmits<{ close: [] }>();
const aiPath = "/monitor/ai-call-records";
const canOpenAi = computed(() =>
  router.getRoutes().some(route => route.path === aiPath)
);

/**
 * 跨页联动：同一 traceId 跳转到 AI 调用记录。
 * 仅当存在 traceId 时可用，避免伪造关联。
 */
async function goAiCallRecords() {
  const traceId = item.value.traceId;
  if (!traceId) return;
  if (!(await router.push({ path: aiPath, query: { traceId } }))) emit("close");
}

interface SystemLogDetailItem extends Payload {
  ip?: string;
  ipLocation?: string;
  osType?: string;
  browserType?: string;
  module?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  bizType?: string;
  bizId?: string;
  operatorId?: string;
  operatorName?: string;
  createdTime?: string;
  method?: string;
  timeCost?: number;
  uri?: string;
  traceId?: string;
  success?: boolean;
}

const props = withDefaults(
  defineProps<{
    data?: SystemLogDetailItem[];
  }>(),
  {
    data: () => []
  }
);

const item = computed<SystemLogDetailItem>(() => props.data?.[0] ?? {});
const activeTab = ref("");

const title = computed(() =>
  [item.value.module, item.value.action].filter(Boolean).join(" · ")
);

const summaryItems = computed<DetailSummaryItem[]>(() => [
  {
    label: "执行结果",
    value: item.value.success ? "成功" : "失败",
    tagType: item.value.success ? "success" : "danger"
  },
  { label: "请求方法", value: item.value.method },
  {
    label: "请求耗时",
    value: item.value.timeCost != null ? `${item.value.timeCost} ms` : undefined
  },
  { label: "请求时间", value: item.value.createdTime }
]);

const requestFields = computed<DetailFieldItem[]>(() => [
  {
    label: "请求接口",
    value: item.value.uri,
    mono: true,
    copy: true,
    full: true
  },
  {
    label: "TraceId",
    value: item.value.traceId,
    mono: true,
    copy: true,
    full: true
  },
  { label: "所属模块", value: item.value.module },
  { label: "操作类型", value: item.value.action },
  { label: "资源类型", value: item.value.resourceType },
  { label: "资源 ID", value: item.value.resourceId, mono: true, copy: true },
  { label: "业务类型", value: item.value.bizType },
  { label: "业务 ID", value: item.value.bizId, mono: true, copy: true }
]);

const operatorFields = computed<DetailFieldItem[]>(() => [
  { label: "操作人", value: item.value.operatorName },
  { label: "操作人 ID", value: item.value.operatorId, mono: true, copy: true },
  { label: "IP 地址", value: item.value.ip, mono: true, copy: true },
  { label: "地点", value: item.value.ipLocation },
  { label: "操作系统", value: item.value.osType },
  { label: "浏览器类型", value: item.value.browserType }
]);

const tabs = computed(() => payloadTabs(item.value));
watch(
  tabs,
  value => {
    activeTab.value = value[0]?.name ?? "";
  },
  { immediate: true }
);
</script>

<template>
  <DetailPage>
    <DetailHeader :title="title || '访问日志'">
      <template #tags>
        <ReStatusTag :active="!!item.success" preset="result" effect="light" />
        <el-button
          v-if="item.traceId && canOpenAi"
          size="small"
          type="primary"
          text
          @click="goAiCallRecords"
        >
          查看同 TraceId 的 AI 调用
        </el-button>
      </template>
      <template #subtitle>
        <span v-if="item.method" class="log-method">{{ item.method }}</span>
        {{ item.uri || "-" }}
      </template>
    </DetailHeader>

    <DetailSummary class="log-summary" :items="summaryItems" />

    <el-alert
      v-if="item.metadataOnly"
      type="info"
      show-icon
      :closable="false"
      title="仅展示审计信息"
      description="该接口涉及敏感业务，已隐藏参数、返回值、请求与响应内容及异常原文。"
    />
    <TracePanel
      v-if="
        item.traceId &&
        canLookupTrace(item.traceId) &&
        hasPerms('log:trace:view')
      "
      :key="item.traceId"
      :trace-id="item.traceId"
    />
    <div class="log-info-grid">
      <DetailSection title="请求信息">
        <DetailFields :items="requestFields" :min-column-width="200" />
      </DetailSection>
      <DetailSection title="操作人与环境">
        <DetailFields :items="operatorFields" :min-column-width="180" />
      </DetailSection>
    </div>

    <DetailSection
      v-if="tabs.length"
      :title="item.metadataOnly ? '异常类别' : '排障数据'"
      :description="
        item.metadataOnly
          ? ''
          : '敏感字段已脱敏，方法返回值与 HTTP 正文分开展示。'
      "
      flush
    >
      <el-tabs v-model="activeTab" class="log-tabs">
        <el-tab-pane
          v-for="tab in tabs"
          :key="tab.name"
          :name="tab.name"
          :label="tab.title"
          lazy
        >
          <el-scrollbar max-height="max(200px, calc(100vh - 420px))">
            <div class="log-payload">
              <ReJsonField :data="tab.data" readonly :deep="3" />
            </div>
          </el-scrollbar>
        </el-tab-pane>
      </el-tabs>
    </DetailSection>
    <el-alert
      v-else-if="!item.metadataOnly"
      :closable="false"
      show-icon
      type="info"
      title="仅有请求摘要，未采集正文或明细已清理。"
    />
  </DetailPage>
</template>

<style scoped>
.log-info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.log-method {
  margin-right: 6px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.log-tabs :deep(.el-tabs__header) {
  padding: 0 16px;
  margin: 0;
}

.log-payload {
  padding: 16px;
}

@media (width <= 550px) {
  .log-summary :deep(.detail-summary__value) {
    font-size: 16px;
    word-break: normal;
    overflow-wrap: anywhere;
  }
}

@media (width <= 1000px) {
  .log-info-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
