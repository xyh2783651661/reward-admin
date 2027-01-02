<script setup lang="ts">
import { DetailCodeBlock, DetailSection } from "@/components/ReDetail";
import ReStatusTag from "@/components/ReStatusTag/index.vue";
import { ReSelect } from "@/components/ReSelect";
import { onMounted, ref, computed } from "vue";
import {
  useCheckRecord,
  formatTime,
  CHECK_TYPE_LABELS,
  REASON_LABELS
} from "../hook/useCheckRecord";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import type { SearchField } from "@/components/ReSearchBar/types";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import { useCopyToClipboard } from "@pureadmin/utils";
import { message } from "@/utils/message";

defineOptions({
  name: "CheckRecord"
});

const props = defineProps<{
  /** 跨 Tab 联动带入的供应商筛选 */
  initialRange?: string[];
  initialStatus?: string;
  initialProvider?: string;
}>();

const emit = defineEmits<{
  (e: "consumed"): void;
}>();

const tableRef = ref();
const moreFilterVisible = ref(false);

const {
  form,
  loading,
  columns,
  dataList,
  pagination,
  dropdownOptions,
  drawerVisible,
  detailLoading,
  detailError,
  drawerItem,
  drawerIndex,
  hasAdvancedFilters,
  openDetail,
  navigateDetail,
  rowClassName,
  onSearch,
  exportLoading,
  onExport,
  resetForm,
  handleSizeChange,
  handleCurrentChange
} = useCheckRecord(tableRef, props.initialProvider);

const { copied, update } = useCopyToClipboard();

function copyText(text?: string | null, label = "内容") {
  if (!text) return;
  update(String(text));
  if (copied.value) message(`${label}已复制`, { type: "success" });
}

const searchFields = computed<SearchField[]>(() => [
  {
    prop: "provider",
    label: "供应商",
    type: "select",
    options: dropdownOptions.providers,
    filterable: true,
    width: "md"
  },
  {
    prop: "status",
    label: "结果",
    type: "select",
    options: dropdownOptions.checkStatusList,
    width: "sm"
  },
  {
    prop: "createdTime",
    label: "检测时间",
    type: "datetimerange",
    valueFormat: "YYYY-MM-DD HH:mm:ss",
    shortcuts: true
  }
]);

if (props.initialRange) form.createdTime = props.initialRange.slice();
if (props.initialStatus) form.status = props.initialStatus;
onMounted(() => {
  onSearch();
  if (props.initialProvider) emit("consumed");
});
</script>

<template>
  <div class="main">
    <!-- 一行式筛选栏 -->
    <ReSearchBar
      v-model="form"
      :fields="searchFields"
      :loading="loading"
      @search="
        form.current = 1;
        onSearch();
      "
      @reset="resetForm"
    />

    <PureTableBar title="检测流水" :columns="columns" @refresh="onSearch">
      <template #buttons>
        <el-popover
          :visible="moreFilterVisible"
          placement="bottom-start"
          :width="300"
          trigger="click"
        >
          <template #reference>
            <el-badge :is-dot="hasAdvancedFilters" class="more-filter-badge">
              <el-button
                :icon="useRenderIcon('ri:filter-3-line')"
                @click="moreFilterVisible = !moreFilterVisible"
              >
                更多筛选
              </el-button>
            </el-badge>
          </template>
          <div class="more-filter-panel">
            <el-form-item label="检测类型" prop="checkType" class="w-full!">
              <ReSelect
                v-model="form.checkType"
                placeholder="全部"
                :options="dropdownOptions.checkTypeList"
              />
            </el-form-item>
            <el-form-item label="故障原因" prop="reason" class="w-full!">
              <ReSelect
                v-model="form.reason"
                placeholder="全部"
                :options="dropdownOptions.failureReasonList"
              />
            </el-form-item>
            <div class="more-filter-panel__footer">
              <el-button
                size="small"
                @click="
                  form.checkType = '';
                  form.reason = '';
                  moreFilterVisible = false;
                  onSearch();
                "
              >
                清空
              </el-button>
              <el-button
                size="small"
                type="primary"
                @click="
                  moreFilterVisible = false;
                  onSearch();
                "
              >
                应用
              </el-button>
            </div>
          </div>
        </el-popover>
        <el-button
          type="success"
          plain
          :icon="useRenderIcon('ep:download')"
          :loading="exportLoading"
          @click="onExport"
        >
          导出
        </el-button>
      </template>
      <template v-slot="{ size, dynamicColumns }">
        <pure-table
          ref="tableRef"
          row-key="id"
          align-whole="center"
          table-layout="auto"
          adaptive
          showOverflowTooltip
          :adaptiveConfig="{ offsetBottom: 108 }"
          :row-class-name="rowClassName"
          :loading="loading"
          :data="dataList"
          :columns="dynamicColumns"
          :pagination="{ ...pagination, size }"
          :header-cell-style="{
            background: 'var(--el-fill-color-light)',
            color: 'var(--el-text-color-primary)'
          }"
          @row-click="openDetail"
          @page-size-change="handleSizeChange"
          @page-current-change="handleCurrentChange"
        />
      </template>
    </PureTableBar>

    <!-- 详情抽屉 -->
    <el-drawer
      v-model="drawerVisible"
      :title="`检测详情 #${drawerItem?.id ?? ''}`"
      size="min(620px, 100vw)"
      destroy-on-close
    >
      <template v-if="drawerItem">
        <div class="detail-nav">
          <el-button
            size="small"
            :disabled="drawerIndex <= 0"
            @click="navigateDetail(-1)"
          >
            上一条
          </el-button>
          <span class="detail-nav__pos">
            {{ drawerIndex + 1 }} / {{ dataList.length }}
          </span>
          <el-button
            size="small"
            :disabled="drawerIndex >= dataList.length - 1"
            @click="navigateDetail(1)"
          >
            下一条
          </el-button>
        </div>
        <el-alert
          v-if="detailError"
          type="warning"
          :title="detailError"
          :closable="false"
        />
        <el-skeleton v-if="detailLoading" :rows="1" animated />

        <el-descriptions :column="2" border size="small" class="mb-3">
          <el-descriptions-item label="供应商">
            {{ drawerItem.provider }}
          </el-descriptions-item>
          <el-descriptions-item label="检测类型">
            {{
              CHECK_TYPE_LABELS[drawerItem.checkType] || drawerItem.checkType
            }}
          </el-descriptions-item>
          <el-descriptions-item label="结果">
            <ReStatusTag
              :active="drawerItem.status === 'SUCCESS'"
              preset="result"
              size="small"
            />
          </el-descriptions-item>
          <el-descriptions-item label="故障原因">
            {{
              REASON_LABELS[drawerItem.reason || ""] || drawerItem.reason || "-"
            }}
          </el-descriptions-item>
          <el-descriptions-item label="HTTP 状态">
            {{ drawerItem.httpStatus || "-" }}
          </el-descriptions-item>
          <el-descriptions-item label="耗时">
            {{
              drawerItem.costTimeMs == null
                ? "未记录"
                : drawerItem.costTimeMs + " ms"
            }}
          </el-descriptions-item>
          <el-descriptions-item label="余额">
            {{
              drawerItem.balanceAmount != null
                ? `${drawerItem.balanceAmount} ${drawerItem.balanceCurrency || ""}`
                : "-"
            }}
          </el-descriptions-item>
          <el-descriptions-item label="剩余配额">
            {{ drawerItem.quotaRemaining ?? "-" }}
          </el-descriptions-item>
          <el-descriptions-item label="请求模型" :span="2">
            {{ drawerItem.remoteModel || "未记录" }}
          </el-descriptions-item>
          <el-descriptions-item label="实际模型" :span="2">
            {{ drawerItem.actualModel || "未记录" }}
          </el-descriptions-item>
          <el-descriptions-item
            v-if="drawerItem.exceptionClass"
            label="异常类"
            :span="2"
          >
            {{ drawerItem.exceptionClass }}
          </el-descriptions-item>
          <el-descriptions-item label="检测时间" :span="2">
            {{ formatTime(drawerItem.createdTime) }}
          </el-descriptions-item>
          <el-descriptions-item label="请求 ID" :span="2">
            <div class="copy-row">
              <span class="copy-row__text">{{
                drawerItem.requestId || "-"
              }}</span>
              <el-button
                v-if="drawerItem.requestId"
                link
                type="primary"
                size="small"
                @click="copyText(drawerItem.requestId, '请求 ID')"
              >
                复制
              </el-button>
            </div>
          </el-descriptions-item>
        </el-descriptions>

        <!-- 错误信息 -->
        <section v-if="drawerItem.errorMessage" class="detail-section">
          <header class="detail-section__head">
            <h4>错误信息</h4>
            <el-button
              link
              type="primary"
              size="small"
              @click="copyText(drawerItem.errorMessage, '错误信息')"
            >
              复制
            </el-button>
          </header>
          <pre class="detail-section__error">{{ drawerItem.errorMessage }}</pre>
        </section>
        <DetailSection v-if="drawerItem.rawPayload" title="供应商返回">
          <DetailCodeBlock
            :content="drawerItem.rawPayload"
            label="供应商返回"
            max-height="38vh"
          />
        </DetailSection>
        <DetailSection v-if="drawerItem.stackTrace" title="异常堆栈">
          <DetailCodeBlock
            :content="drawerItem.stackTrace"
            label="异常堆栈"
            max-height="38vh"
          />
        </DetailSection>
      </template>
    </el-drawer>
  </div>
</template>

<style lang="scss" scoped>
.more-filter-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;

  :deep(.el-form-item) {
    margin-bottom: 8px;
  }
}

.more-filter-panel__footer {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

/* 失败行左侧描边 */
:deep(.check-row-fail) {
  td:first-child {
    box-shadow: inset 3px 0 0 var(--el-color-danger);
  }
}

:deep(.el-table__row) {
  cursor: pointer;
}

.detail-nav {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.detail-nav__pos {
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.copy-row {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.copy-row__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-section {
  margin-top: 16px;
}

.detail-section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;

  h4 {
    margin: 0;
    font-size: var(--ra-font-sm);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.detail-section__error {
  max-height: 200px;
  padding: 10px 12px;
  margin: 0;
  overflow: auto;
  font-size: var(--ra-font-xs);
  line-height: 1.6;
  color: var(--el-color-danger);
  word-break: break-all;
  white-space: pre-wrap;
  background: var(--el-color-danger-light-9);
  border-radius: var(--ra-radius-md);
}
</style>
