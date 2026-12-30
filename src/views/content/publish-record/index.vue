<script setup lang="ts">
import { RA_DRAWER_WIDTH } from "@/constants";
import { needsAuthorization, failureSummary } from "./failure";
import { onMounted, onActivated, nextTick, ref, watch } from "vue";
import AttemptHistory from "./AttemptHistory.vue";
import FailureSummary from "./FailureSummary.vue";
import { useRoute, onBeforeRouteLeave } from "vue-router";
import {
  usePublishRecord,
  RECORD_STATUS_LABELS,
  RECORD_SOURCE_LABELS
} from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import ReTableEmpty from "@/components/ReTableEmpty/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import { message } from "@/utils/message";

import Refresh from "~icons/ep/refresh";

defineOptions({
  name: "PublishRecord"
});

const {
  loading,
  loadError,
  isFiltered,
  clearFilters,
  dataList,
  columns,
  searchFields,
  form,
  pagination,
  detail,
  detailVisible,
  detailLoading,
  detailId,
  detailError,
  stats,
  statsBusy,
  statsScope,
  statsError,
  refreshStats,
  filterFailures,
  packageFilterLabel,
  clearPackageFilter,
  openPackage,
  resolveFailure,
  openPlatform,
  loadPlatforms,
  applyRouteQuery,
  isSelfNavigation,
  hasManagedKey,
  syncToUrl,
  onSearch,
  refreshAll,
  handleSearch,
  resetForm,
  handleSizeChange,
  handleCurrentChange,
  openDetail,
  formatDateTime,
  formatDuration
} = usePublishRecord();

async function copyDetail() {
  if (!detail.value?.message) return;
  try {
    await navigator.clipboard.writeText(failureSummary(detail.value));
    message("失败原因已复制", { type: "success" });
  } catch {
    message("复制失败，请选中原因文本手动复制", { type: "warning" });
  }
}

const root = ref<HTMLElement>();
function tableScroll() {
  return root.value?.querySelector<HTMLElement>(
    ".el-table__body-wrapper .el-scrollbar__wrap"
  );
}
onBeforeRouteLeave(() => {
  // 将滚动位置留在当前历史记录，浏览器返回和页面重新挂载都可还原。
  // 浏览器前进或后退会先切换历史条目，不能把当前位置写到目标页。
  if (history.state?.current === route.fullPath)
    history.replaceState(
      { ...history.state, recordScroll: tableScroll()?.scrollTop ?? 0 },
      ""
    );
  detailVisible.value = false;
});
async function restoreScroll() {
  await nextTick();
  const el = tableScroll();
  if (
    el &&
    route.path === pagePath &&
    Number.isFinite(history.state?.recordScroll)
  ) {
    el.scrollTop = history.state.recordScroll;
  }
}
onActivated(restoreScroll);
onMounted(async () => {
  // 顺序固定：先拿到平台选项，再套用 URL 过滤，否则 select 选中值会因为
  // 选项尚未加载而被清空，用户会看到"筛了但没生效"。
  await loadPlatforms();
  applyRouteQuery();
  await refreshAll();
  await restoreScroll();
});

// 页面被缓存复用时不会重新 mounted，从内容包 / 平台页再次跳入靠 query 变化刷新
const route = useRoute();
const pagePath = route.path;
watch(
  () => route.query,
  async query => {
    if (route.path !== pagePath || isSelfNavigation(query)) return;
    // 切回缓存标签页时地址常不带 query：保留当前筛选并补写回 URL
    if (!hasManagedKey(query)) {
      syncToUrl();
      return;
    }
    applyRouteQuery();
    await refreshAll();
    await restoreScroll();
  }
);
</script>

<template>
  <div ref="root" class="main">
    <!-- ==================== 列表 ==================== -->
    <ReSearchBar
      v-model="form"
      :fields="searchFields"
      :loading="loading"
      @search="handleSearch"
      @reset="resetForm"
    />

    <el-alert
      v-if="form.packageId"
      type="info"
      :closable="false"
      class="package-filter"
    >
      <span>当前仅显示内容包</span>
      <el-tag closable size="small" class="mx-2" @close="clearPackageFilter">
        {{ packageFilterLabel }}
      </el-tag>
      <span>的发布记录</span>
    </el-alert>

    <FailureSummary
      :stats="stats"
      :scope="statsScope"
      :error="statsError"
      :loading="statsBusy"
      @filter="filterFailures"
      @retry="refreshStats"
    />
    <el-tag
      v-if="form.errorType"
      closable
      class="mb-2"
      @close="
        form.errorType = '';
        handleSearch();
      "
      >失败归类 ·
      {{
        searchFields
          .find(f => f.prop === "errorType")
          ?.options?.find(o => o.value === form.errorType)?.label ||
        form.errorType
      }}</el-tag
    >
    <PureTableBar title="发布记录" :columns="columns" @refresh="refreshAll">
      <template #buttons>
        <el-button :icon="useRenderIcon(Refresh)" @click="refreshAll">
          刷新
        </el-button>
      </template>
      <template v-slot="{ size, dynamicColumns }">
        <pure-table
          row-key="id"
          align-whole="center"
          table-layout="fixed"
          adaptive
          showOverflowTooltip
          :adaptiveConfig="{ offsetBottom: 108 }"
          :loading="loading"
          :data="dataList"
          :columns="dynamicColumns"
          :pagination="{ ...pagination, size }"
          :header-cell-style="{
            background: 'var(--el-fill-color-light)'
          }"
          @page-size-change="handleSizeChange"
          @page-current-change="handleCurrentChange"
        >
          <template #empty>
            <ReTableEmpty
              :error="loadError"
              :filtered="isFiltered"
              @retry="refreshAll"
              @reset="clearFilters"
            />
          </template>
        </pure-table>
      </template>
    </PureTableBar>

    <!-- ==================== 详情抽屉 ==================== -->
    <el-drawer
      v-model="detailVisible"
      title="发布记录详情"
      :size="RA_DRAWER_WIDTH.detail"
    >
      <div v-loading="detailLoading">
        <el-alert
          v-if="detailError"
          type="error"
          :title="detailError"
          :closable="false"
        >
          <el-button
            type="primary"
            link
            @click="detailId && openDetail(detailId)"
            >重试</el-button
          >
        </el-alert>
        <template v-if="detail">
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="业务日期">
              {{ detail.bizDate || "-" }}
            </el-descriptions-item>
            <el-descriptions-item label="内容包">
              <el-link
                v-if="detail.packageId"
                type="primary"
                :underline="false"
                @click="openPackage(detail)"
              >
                {{ detail.packageTitle || `包 ${detail.packageId}` }}
              </el-link>
              <span v-else>-</span>
            </el-descriptions-item>
            <el-descriptions-item label="平台">
              <el-link
                type="primary"
                :underline="false"
                @click="openPlatform(detail.platformCode)"
              >
                {{ detail.platformName || detail.platformCode }}
              </el-link>
            </el-descriptions-item>
            <el-descriptions-item label="结果">
              <el-tag
                size="small"
                :type="detail.status === 'success' ? 'success' : 'danger'"
                effect="plain"
              >
                {{ RECORD_STATUS_LABELS[detail.status] || detail.status }}
              </el-tag>
              <span v-if="detail.attemptNo > 1" class="ml-2 text-xs">
                第 {{ detail.attemptNo }} 次尝试
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="失败归类">
              {{
                detail.status === "success" ? "-" : detail.errorTypeLabel || "-"
              }}
            </el-descriptions-item>
            <el-descriptions-item label="耗时">
              {{ formatDuration(detail.durationMs) }}
            </el-descriptions-item>
            <el-descriptions-item label="开始时间">
              {{ formatDateTime(detail.startedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="结束时间">
              {{ formatDateTime(detail.finishedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="执行机器">
              {{ detail.clientHost || "-" }}
              <span v-if="detail.clientVersion"
                >/ v{{ detail.clientVersion }}</span
              >
            </el-descriptions-item>
            <el-descriptions-item label="来源">
              {{
                RECORD_SOURCE_LABELS[detail.source || "api"] || detail.source
              }}
            </el-descriptions-item>
            <el-descriptions-item label="任务标识">
              {{ detail.taskId || "-" }}
            </el-descriptions-item>
            <el-descriptions-item
              v-if="
                detail.externalUrl && /^https?:\/\//i.test(detail.externalUrl)
              "
              label="外部链接"
            >
              <el-link
                :href="detail.externalUrl"
                target="_blank"
                rel="noopener noreferrer"
                type="primary"
              >
                {{ detail.externalUrl }}
              </el-link>
            </el-descriptions-item>
          </el-descriptions>
          <AttemptHistory
            v-if="detail.packageId && detail.platformCode"
            :key="detail.id"
            :record="detail"
            @open="openDetail"
          />

          <!-- 仅展示与复制安全摘要 -->
          <div v-if="detail.status !== 'success'" class="reason-block">
            <div class="reason-header">
              <span>失败原因</span>
              <el-button
                v-if="needsAuthorization(detail) || detail.packageId"
                type="primary"
                link
                @click="resolveFailure(detail)"
                >{{
                  needsAuthorization(detail) ? "核对授权" : "检查内容包"
                }}</el-button
              >
              <el-button link type="primary" size="small" @click="copyDetail">
                复制
              </el-button>
            </div>
            <pre class="reason-text">{{ failureSummary(detail) }}</pre>
          </div>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
.package-filter {
  margin-bottom: 12px;
}

.reason-block {
  margin-top: 16px;
}

.reason-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: var(--ra-font-sm);
  font-weight: 600;
}

/* 等宽 + 保留换行：失败原因多半是 CLI 的 stderr，挤成一段会丢失结构 */
.reason-text {
  max-height: 320px;
  padding: 10px;
  overflow: auto;
  font-family: var(--el-font-family-monospace, monospace);
  font-size: var(--ra-font-xs);
  line-height: 1.6;
  word-break: break-all;
  white-space: pre-wrap;
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-sm);
}
</style>
