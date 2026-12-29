<script setup lang="ts">
import { ref, computed } from "vue";
import { useRecordLink } from "@/hooks/useRecordLink";
import { getSysNoticeDetail } from "@/api/notice";
import { resultData, getErrorMessage } from "@/utils/error";
import { message } from "@/utils/message";
import { alertStates, alertMeta } from "./utils/records";
import { sourceName } from "./utils/business";
import { hasPerms } from "@/utils/auth";
import NoticeRecords from "./NoticeRecords.vue";
import {
  createReusableTemplate,
  useMediaQuery,
  useEventBus
} from "@vueuse/core";
import type { FormItemProps } from "./utils/types";
import { stages, stageLabel, targets } from "./utils/model";
import NoticeDetails from "./NoticeDetails.vue";
import { useSysNotice } from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import Delete from "~icons/ep/delete";
import EditPen from "~icons/ep/edit-pen";
import AddFill from "~icons/ri/add-circle-line";

defineOptions({
  name: "SystemNotice"
});

const compact = useMediaQuery("(max-width: 840px)");
const [DefineActions, NoticeActions] = createReusableTemplate<{
  row: FormItemProps;
  size?: "small" | "default" | "large";
}>();
const records = ref<InstanceType<typeof NoticeRecords>>();
const canManage = computed(() =>
  ["add", "edit", "publish", "withdraw", "delete"].some(p =>
    hasPerms("notice:sysNotice:" + p)
  )
);
const tableRef = ref();
const detail = ref<InstanceType<typeof NoticeDetails>>();

const {
  overview,
  overviewFailed,
  counts,
  admin,
  summaryError,
  loadError,
  form,
  loading,
  columns,
  dataList,
  pagination,
  searchFields,
  onSearch,
  resetForm,
  openDialog,
  handleDelete,
  handlePublish,
  handleWithdraw,
  handleSizeChange,
  handleCurrentChange,
  handleSelectionChange
} = useSysNotice(tableRef);

const alertUpdates = useEventBus("notice-alert-changed");
alertUpdates.on(() => onSearch());
useRecordLink("noticeId", async (id, current) => {
  try {
    const data = resultData(await getSysNoticeDetail(id));
    if (!data) throw new Error("未找到公告");
    if (current()) detail.value?.open(data as FormItemProps);
  } catch (e) {
    if (current())
      message(getErrorMessage(e, "公告详情加载失败"), { type: "error" });
  }
});

function filterAlerts(key: string) {
  const clear = form.alertState === key;
  form.alertState = clear ? "" : key;
  form.stage = "all";
  handleSearch();
}
function handleSearch() {
  form.current = 1;
  onSearch();
}
</script>

<template>
  <div class="main notice-page">
    <div
      class="stage-strip"
      role="group"
      aria-label="按阶段筛选，数量为全部公告统计"
    >
      <button
        v-for="item in stages"
        :key="item.key"
        type="button"
        :aria-pressed="form.stage === item.key"
        @click="
          form.alertState = '';
          form.stage = item.key;
          handleSearch();
        "
      >
        <span>{{ item.label }}</span>
        <strong>{{
          overview[item.key === "all" ? "total" : item.key] ?? "—"
        }}</strong>
      </button>
    </div>
    <el-alert
      v-if="overviewFailed"
      type="warning"
      title="阶段统计暂不可用，仍可筛选。请刷新重试。"
      :closable="false"
    />
    <section v-if="admin" class="alert-bar" aria-label="告警跟进">
      <strong>告警跟进</strong>
      <button
        v-for="item in alertStates"
        :key="item.key"
        type="button"
        :aria-pressed="form.alertState === item.key"
        @click="filterAlerts(item.key)"
      >
        <span>{{ item.label }}</span
        ><b>{{ counts[item.key] ?? "—" }}</b>
      </button>
      <el-button
        v-if="form.alertState"
        text
        size="small"
        @click="filterAlerts(form.alertState)"
        >清除状态</el-button
      >
      <span v-if="summaryError" role="alert"
        >统计加载失败
        <el-button link type="primary" @click="onSearch">重试</el-button></span
      >
      <span v-else class="alert-hint">全局统计 · 不含未跟进就已下线的告警</span>
    </section>
    <ReSearchBar
      v-model="form"
      :visible-count="4"
      :fields="searchFields"
      :loading="loading"
      @search="handleSearch"
      @reset="resetForm"
    />

    <DefineActions v-slot="{ row, size }">
      <el-button link type="primary" :size="size" @click="detail?.open(row)"
        >详情</el-button
      >
      <el-button
        v-if="!row.source"
        v-perms="'notice:sysNotice:edit'"
        class="reset-margin"
        link
        type="primary"
        :size="size"
        :icon="useRenderIcon(EditPen)"
        @click="openDialog('修改', row)"
      >
        编辑
      </el-button>
      <el-button
        v-if="
          !row.source && (Number(row.status) === 0 || Number(row.status) === 2)
        "
        v-perms="'notice:sysNotice:publish'"
        class="reset-margin"
        link
        type="success"
        :size="size"
        @click="handlePublish(row)"
      >
        发布
      </el-button>
      <el-button
        v-if="Number(row.status) === 1"
        v-perms="'notice:sysNotice:withdraw'"
        class="reset-margin"
        link
        type="warning"
        :size="size"
        @click="handleWithdraw(row)"
      >
        撤回
      </el-button>
      <el-popconfirm
        v-if="Number(row.status) !== 1"
        :title="`是否确认删除「${row.title || row.id}」？`"
        @confirm="handleDelete(row)"
      >
        <template #reference>
          <el-button
            v-perms="'notice:sysNotice:delete'"
            class="reset-margin"
            link
            type="danger"
            :size="size"
            :icon="useRenderIcon(Delete)"
          >
            删除
          </el-button>
        </template>
      </el-popconfirm>
    </DefineActions>
    <section
      v-if="compact"
      v-loading="loading"
      class="notice-cards"
      aria-label="公告列表"
    >
      <header>
        <strong>公告列表 · {{ pagination.total }}</strong>
        <div>
          <el-button size="small" @click="onSearch">刷新</el-button>
          <el-button v-if="canManage" size="small" @click="records?.open()"
            >公告记录</el-button
          >
          <el-button
            v-perms="'notice:sysNotice:add'"
            size="small"
            type="primary"
            @click="openDialog()"
            >新增公告</el-button
          >
        </div>
      </header>
      <el-empty v-if="loadError" :description="loadError"
        ><el-button @click="onSearch">重试</el-button></el-empty
      >
      <el-empty
        v-else-if="!loading && !dataList.length"
        description="暂无符合条件的公告"
      />
      <article v-for="row in dataList" :key="row.id">
        <header>
          <strong>{{ row.title }}</strong
          ><el-tag
            size="small"
            :type="stages.find(item => item.key === row.stage)?.tone"
            >{{ stageLabel(row.stage) }}</el-tag
          >
        </header>
        <p>
          {{
            targets(row.platformMask || 15)
              .map(p => p.label)
              .join(" · ")
          }}
        </p>
        <p v-if="row.alert" class="progress-line">
          <el-tag size="small" :type="alertMeta(row.alert.state)?.tone">{{
            alertMeta(row.alert.state)?.label
          }}</el-tag>
          {{ row.alert.operator || "等待跟进" }}
        </p>
        <p v-if="row.source">
          {{ sourceName(row.source)
          }}<span v-if="Number(row.repeatCount) > 0">
            · 累计 {{ Number(row.repeatCount) + 1 }} 次</span
          >
        </p>
        <p v-if="row.stage === 'scheduled'">
          {{ row.publishTime?.replace("T", " ") }} 生效
        </p>
        <p>
          v{{ row.version }} · 本版已读 {{ row.currentReaders ?? 0 }} ·
          仅旧版已读 {{ row.earlierReaders ?? 0 }}
        </p>
        <footer><NoticeActions :row="row" /></footer>
      </article>
      <el-pagination
        v-if="pagination.total > pagination.pageSize"
        size="small"
        layout="prev,pager,next"
        :page-size="pagination.pageSize"
        :current-page="pagination.currentPage"
        :total="pagination.total"
        :pager-count="5"
        @current-change="handleCurrentChange"
      />
    </section>
    <PureTableBar
      v-else
      title="公告列表"
      :columns="columns"
      @refresh="onSearch"
    >
      <template #buttons>
        <el-button v-if="canManage" @click="records?.open()"
          >公告记录</el-button
        >
        <el-button
          v-perms="'notice:sysNotice:add'"
          type="primary"
          :icon="useRenderIcon(AddFill)"
          @click="openDialog()"
        >
          新增公告
        </el-button>
      </template>
      <template v-slot="{ size, dynamicColumns }">
        <pure-table
          ref="tableRef"
          row-key="id"
          align-whole="center"
          showOverflowTooltip
          table-layout="auto"
          :loading="loading"
          :size="size"
          max-height="max(340px, calc(100vh - 455px))"
          :data="dataList"
          :columns="dynamicColumns"
          :pagination="{ ...pagination, size }"
          :header-cell-style="{
            background: 'var(--el-fill-color-light)',
            color: 'var(--el-text-color-primary)'
          }"
          @selection-change="handleSelectionChange"
          @page-size-change="handleSizeChange"
          @page-current-change="handleCurrentChange"
        >
          <template #empty>
            <el-empty v-if="loadError" :description="loadError"
              ><el-button @click="onSearch">重试</el-button></el-empty
            >
            <el-empty v-else-if="!loading" description="暂无符合条件的公告" />
          </template>
          <template #operation="{ row }">
            <NoticeActions :row="row" :size="size" />
          </template>
        </pure-table>
      </template>
    </PureTableBar>
    <NoticeRecords v-if="canManage" ref="records" />
    <NoticeDetails
      ref="detail"
      @changed="alertUpdates.emit()"
      @records="id => records?.open(id)"
      @copy="row => openDialog('复制', row)"
    />
  </div>
</template>

<style lang="scss" scoped>
.alert-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 12px 14px;
  margin-bottom: 12px;
  font-size: 13px;
  background: var(--el-bg-color);
  border-radius: var(--ra-radius-md);

  button:not(.el-button) {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    padding: 6px 10px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    background: var(--el-fill-color-light);
    border: 1px solid transparent;
    border-radius: 6px;

    &:hover,
    &[aria-pressed="true"] {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      border-color: var(--el-color-primary-light-5);
    }
  }
}

.alert-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

:deep(.progress-line) {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 5px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notice-cards {
  padding: 14px;
  background: var(--el-bg-color);
  border-radius: var(--ra-radius-md);

  header,
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
  }

  strong {
    overflow-wrap: anywhere;
  }

  article {
    padding: 14px 0;
    margin-top: 12px;
    border-top: 1px solid var(--el-border-color-light);
  }

  p {
    margin: 7px 0;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  footer {
    margin-top: 12px;
  }
}

.stage-strip {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;

  @media (width<=980px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (width<=580px) {
    gap: 6px;

    button {
      flex-direction: column;
      padding: 7px 2px;
    }
  }

  button {
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: space-between;
    padding: 12px 15px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color-light);
    border-radius: var(--ra-radius-md);
  }

  button:hover,
  button[aria-pressed="true"] {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-color: var(--el-color-primary);
  }

  strong {
    font-size: 20px;
    font-variant-numeric: tabular-nums;
  }
}

:deep(.notice-title-cell) {
  min-width: 0;
  text-align: left;
}

:deep(.notice-title-line) {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

:deep(.notice-title-text) {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

:deep(.notice-content-preview) {
  display: -webkit-box;
  margin-top: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  font-size: var(--ra-font-xs);
  line-height: 20px;
  color: var(--el-text-color-secondary);
  -webkit-box-orient: vertical;
}

:deep(.notice-priority-cell),
:deep(.notice-status-cell),
:deep(.notice-time-cell) {
  display: flex;
  flex-direction: column;
  gap: 5px;
  align-items: center;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

:deep(.notice-platform-cell) {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
}

:deep(.notice-time-cell em) {
  font-style: normal;
  color: var(--el-text-color-placeholder);
}

:deep(.notice-empty-text) {
  color: var(--el-text-color-placeholder);
}
</style>
