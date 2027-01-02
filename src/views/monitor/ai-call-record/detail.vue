<script setup lang="ts">
import dayjs from "dayjs";
import { computed } from "vue";
import {
  DetailCodeBlock,
  DetailFields,
  DetailHeader,
  DetailLayout,
  DetailPage,
  DetailSection,
  DetailSummary,
  useDetailCopy,
  type DetailFieldItem,
  type DetailSummaryItem
} from "@/components/ReDetail";
import type { AiCallRecordDetail } from "./types";
import { getStatusType } from "./status";

const props = withDefaults(
  defineProps<{
    record?: Partial<AiCallRecordDetail> | null;
  }>(),
  {
    record: () => ({})
  }
);

const { copyText } = useDetailCopy();
function normalizeContent(value?: string | null) {
  return typeof value === "string" ? value : "";
}

function formatTime(value?: string | null) {
  return value ? dayjs(value).format("YYYY-MM-DD HH:mm:ss") : undefined;
}

const detailRecord = computed<AiCallRecordDetail>(() => {
  // 后端 detail 接口返回 provider（list 接口返回 model 为兼容别名）；统一取 provider，回退 model
  const rawProvider = String(
    props.record?.provider ?? props.record?.model ?? ""
  );

  return {
    id: Number(props.record?.id ?? 0),
    bizType: String(props.record?.bizType ?? ""),
    bizId: String(props.record?.bizId ?? ""),
    model: rawProvider,
    provider: rawProvider,
    templateName: String(props.record?.templateName ?? ""),
    costTimeMs: props.record?.costTimeMs,
    promptTokens: props.record?.promptTokens,
    responseTokens: props.record?.responseTokens,
    totalTokens: props.record?.totalTokens,
    finishReason: normalizeContent(props.record?.finishReason),
    status: String(props.record?.status ?? ""),
    errorMessage: normalizeContent(props.record?.errorMessage),
    operator: String(props.record?.operator ?? ""),
    traceId: String(props.record?.traceId ?? ""),
    remoteModel: normalizeContent(props.record?.remoteModel),
    actualModel: normalizeContent(props.record?.actualModel),
    streamMode: props.record?.streamMode,
    maxTokens: props.record?.maxTokens,
    retryCount: props.record?.retryCount,
    fallbackTried: normalizeContent(props.record?.fallbackTried),
    exceptionClass: normalizeContent(props.record?.exceptionClass),
    createdTime: String(props.record?.createdTime ?? ""),
    updatedTime: String(props.record?.updatedTime ?? "")
  };
});

const hasError = computed(() => !!detailRecord.value.errorMessage.trim());

/**
 * 请求模型与供应商实际返回的模型是否不一致。
 *
 * 不一致意味着供应商做了别名解析、版本重定向或静默降级，
 * 计费口径与模型能力都可能与配置预期不同，详情页需要显式提示。
 */
const hasModelDrift = computed(() => {
  const requested = detailRecord.value.remoteModel.trim().toLowerCase();
  const actual = detailRecord.value.actualModel.trim().toLowerCase();
  return !!requested && !!actual && requested !== actual;
});

const modelDriftHint = computed(() =>
  hasModelDrift.value
    ? `与请求模型「${detailRecord.value.remoteModel}」不一致：供应商做了别名解析或降级`
    : detailRecord.value.remoteModel
      ? "与请求模型一致"
      : "未记录请求模型"
);

const headerTitle = computed(
  () => detailRecord.value.templateName || "AI 调用详情"
);

const summaryItems = computed<DetailSummaryItem[]>(() => {
  const item = detailRecord.value;
  const total =
    item.totalTokens ??
    (item.promptTokens != null && item.responseTokens != null
      ? item.promptTokens + item.responseTokens
      : "未记录");

  return [
    {
      label: "调用状态",
      value: item.status || "UNKNOWN",
      tagType: getStatusType(item.status)
    },
    {
      label: "调用耗时",
      value: item.costTimeMs == null ? "未记录" : `${item.costTimeMs} ms`
    },
    { label: "总 Tokens", value: total },
    { label: "Prompt Tokens", value: item.promptTokens ?? "未记录" },
    { label: "Response Tokens", value: item.responseTokens ?? "未记录" }
  ];
});

const callFields = computed<DetailFieldItem[]>(() => {
  const item = detailRecord.value;

  return [
    { label: "调用供应商", value: item.provider },
    { label: "请求模型", value: item.remoteModel, mono: true, copy: true },
    // 实际模型走 #actualModel 插槽渲染：与请求模型不一致时需要 tag + tooltip 提示，
    // DetailFieldItem 的字段配置不支持 hint，故单独渲染
    {
      key: "actualModel",
      label: "实际模型",
      value: item.actualModel || undefined
    },
    {
      label: "调用模式",
      value:
        item.streamMode == null
          ? "未记录"
          : Number(item.streamMode) === 1
            ? "流式"
            : "同步"
    },
    { label: "结束原因", value: item.finishReason },
    { label: "max_tokens", value: item.maxTokens ?? "未记录" },
    { label: "重试次数", value: item.retryCount ?? "未记录" },
    { label: "故障转移供应商", value: item.fallbackTried, full: true },
    { label: "异常类", value: item.exceptionClass, mono: true, full: true }
  ];
});

const traceFields = computed<DetailFieldItem[]>(() => {
  const item = detailRecord.value;

  return [
    { label: "记录 ID", value: item.id || undefined, mono: true },
    { label: "操作人", value: item.operator },
    { label: "业务类型", value: item.bizType },
    { label: "业务 ID", value: item.bizId, mono: true, copy: true },
    { label: "模板名称", value: item.templateName, copy: true, full: true },
    {
      label: "TraceId",
      value: item.traceId,
      mono: true,
      copy: true,
      full: true
    },
    { label: "创建时间", value: formatTime(item.createdTime), full: true },
    { label: "更新时间", value: formatTime(item.updatedTime), full: true }
  ];
});
</script>

<template>
  <DetailPage>
    <DetailHeader :title="headerTitle">
      <template #tags>
        <el-tag :type="getStatusType(detailRecord.status)" effect="light">
          {{ detailRecord.status || "UNKNOWN" }}
        </el-tag>
      </template>
      <template #subtitle>
        {{ detailRecord.bizType || "-" }}
        <span class="ai-detail__sep">/</span>
        {{ detailRecord.bizId || "-" }}
      </template>
      <template #actions>
        <el-button
          size="small"
          @click="copyText(detailRecord.traceId, 'TraceId')"
        >
          复制 TraceId
        </el-button>
      </template>
    </DetailHeader>

    <DetailSummary :items="summaryItems" />

    <el-alert
      v-if="hasError && !record?.diagnosticsVisible"
      :title="detailRecord.errorMessage"
      type="error"
      :closable="false"
      show-icon
    />

    <DetailLayout :aside-width="380">
      <template v-if="record?.diagnosticsVisible">
        <DetailSection v-if="hasError" title="错误详情">
          <DetailCodeBlock
            :content="detailRecord.errorMessage"
            label="错误详情"
            max-height="32vh"
          />
        </DetailSection>
        <DetailSection
          :title="
            record.responseSource === 'EXAM_SUMMARY' ? '考试总结' : 'AI 响应'
          "
          :description="
            record.responseSource === 'REWARD_ARCHIVE'
              ? '来自奖励总结归档'
              : record.responseSource === 'EXAM_SUMMARY'
                ? '来自业务存档，内容经过业务处理'
                : undefined
          "
        >
          <DetailCodeBlock
            :content="record.response || ''"
            label="AI 响应"
            max-height="48vh"
            :empty-text="
              ['INIT', 'PROCESSING', 'STREAMING'].includes(detailRecord.status)
                ? '调用尚未结束'
                : '此记录未保存响应正文'
            "
          />
        </DetailSection>
        <DetailSection title="提示词">
          <DetailCodeBlock
            :content="record.prompt || ''"
            label="提示词"
            max-height="48vh"
            empty-text="此记录未保存提示词"
          />
        </DetailSection>
        <DetailSection v-if="record.stackTrace" title="异常堆栈">
          <DetailCodeBlock
            :content="record.stackTrace"
            label="异常堆栈"
            max-height="36vh"
          />
        </DetailSection>
      </template>
      <DetailSection title="路由与费用">
        <DetailFields
          :items="[
            { label: '业务场景', value: record?.routeScene || '历史记录' },
            {
              label: '预估费用',
              value:
                record?.estimatedCny == null
                  ? '未记录'
                  : '¥' + record.estimatedCny
            },
            {
              label: '选择及排除原因',
              value: record?.routeReason || '沿用原路由',
              full: true
            }
          ]"
        />
      </DetailSection>
      <template #aside>
        <DetailSection title="调用参数">
          <DetailFields :items="callFields" :min-column-width="150">
            <template #actualModel="{ item }">
              <el-tooltip
                v-if="item.value"
                :content="modelDriftHint"
                placement="top"
              >
                <el-tag
                  size="small"
                  :type="hasModelDrift ? 'warning' : 'info'"
                  effect="plain"
                >
                  {{ item.value }}
                </el-tag>
              </el-tooltip>
              <span v-else>-</span>
            </template>
          </DetailFields>
        </DetailSection>
        <DetailSection title="业务与追踪">
          <DetailFields :items="traceFields" :min-column-width="150" />
        </DetailSection>
      </template>
    </DetailLayout>
  </DetailPage>
</template>

<style scoped>
.ai-detail__sep {
  margin: 0 6px;
  color: var(--el-border-color);
}

:deep(.el-alert__title) {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
