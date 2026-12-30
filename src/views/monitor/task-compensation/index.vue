<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { createReusableTemplate, useMediaQuery } from "@vueuse/core";
import type { TaskMetadata } from "@/api/task";
import { useTableViewport } from "@/hooks/useTableViewport";
import { hasPerms } from "@/utils/auth";
import ArchiveRepair from "./ArchiveRepair.vue";
import { REPAIR_CODE, DAILY_CODE } from "./runs";
import { useTaskCompensation } from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import Search from "~icons/ri/search-line";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiPlayCircleLine from "~icons/ri/play-circle-line";

defineOptions({
  name: "TaskCompensation"
});

import RecentRuns from "./RecentRuns.vue";
const recent = ref<InstanceType<typeof RecentRuns>>();
const { tableRef, tableHeight } = useTableViewport();
const router = useRouter();
const compact = useMediaQuery("(max-width: 840px)");
const [DefineActions, TaskActions] = createReusableTemplate<{
  row: TaskMetadata;
  size?: "small" | "default" | "large";
}>();
const inventory = ref<InstanceType<typeof ArchiveRepair>>();
const repairEnabled = computed(
  () =>
    hasPerms("monitor:taskCompensation:trigger") &&
    taskList.value.some(t => t.code === REPAIR_CODE && t.compensable)
);

const {
  loading,
  taskList,
  parentFor,
  loadError,
  submitting,
  keyword,
  filteredList,
  columns,
  onSearch,
  openTriggerDialog
} = useTaskCompensation(() => recent.value?.refresh());
</script>

<template>
  <div class="main">
    <ArchiveRepair
      v-if="repairEnabled"
      ref="inventory"
      :running="!!(recent?.running(REPAIR_CODE) || recent?.running(DAILY_CODE))"
      @submitted="recent?.refresh()"
    />
    <RecentRuns
      ref="recent"
      :tasks="taskList"
      @inventory-changed="inventory?.refresh()"
    />
    <el-alert
      v-if="loadError"
      type="warning"
      :title="loadError"
      :closable="false"
    />
    <el-alert
      v-if="filteredList.some(t => parentFor(t.code))"
      type="warning"
      :closable="false"
      title="已定位原执行。重试将按当前配置完整执行，请先核对已完成的业务，防止重复发送。"
    />
    <DefineActions v-slot="{ row, size }">
      <el-button
        link
        type="primary"
        @click="
          router.push({
            path: '/log/operation',
            query: { taskCode: row.code }
          })
        "
        >历史</el-button
      >
      <el-button
        v-if="parentFor(row.code)"
        link
        @click="
          router.push({
            path: '/log/operation',
            query: { executionId: parentFor(row.code) }
          })
        "
        >原执行</el-button
      >
      <el-button
        v-if="row.code === REPAIR_CODE && repairEnabled"
        link
        type="primary"
        @click="inventory?.review()"
        >核对库存</el-button
      >
      <el-button
        v-if="row.code !== REPAIR_CODE"
        v-perms="'monitor:taskCompensation:trigger'"
        class="reset-margin outline-hidden!"
        link
        type="primary"
        :size="size"
        :disabled="
          !row.compensable ||
          submitting.has(row.code) ||
          recent?.running(row.code)
        "
        :icon="useRenderIcon(RiPlayCircleLine)"
        @click="openTriggerDialog(row)"
      >
        {{
          recent?.running(row.code) || submitting.has(row.code)
            ? "补偿中"
            : row.compensable
              ? parentFor(row.code)
                ? "重试任务"
                : row.code === DAILY_CODE
                  ? "整批下载"
                  : "触发补偿"
              : "已禁用"
        }}
      </el-button>
    </DefineActions>
    <section v-if="compact" v-loading="loading" class="task-cards">
      <header>
        <strong>任务列表 · {{ filteredList.length }}</strong>
        <el-button type="primary" link :loading="loading" @click="onSearch"
          >刷新任务</el-button
        >
      </header>
      <el-input
        v-model="keyword"
        clearable
        placeholder="搜索任务码 / 名称 / 描述"
        :prefix-icon="useRenderIcon(Search)"
      />
      <article v-for="row in filteredList" :key="row.code">
        <header>
          <strong>{{ row.name }}</strong>
          <el-tag :type="row.compensable ? 'success' : 'info'" size="small">{{
            row.compensable ? "允许补偿" : "已禁用"
          }}</el-tag>
        </header>
        <small>{{ row.code }}</small>
        <p v-if="row.description">{{ row.description }}</p>
        <small v-if="row.dependsOn?.length"
          >需核对 {{ row.dependsOn.length }} 项前置依赖</small
        >
        <footer><TaskActions :row="row" /></footer>
      </article>
      <el-empty
        v-if="!loading && !filteredList.length"
        :image-size="60"
        description="暂无匹配任务"
      />
    </section>
    <PureTableBar
      v-else
      title="定时任务补偿"
      :columns="columns"
      @refresh="onSearch"
    >
      <template #buttons>
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索任务码 / 名称 / 描述"
          :prefix-icon="useRenderIcon(Search)"
          style="width: 260px"
        />
      </template>

      <template v-slot="{ size, dynamicColumns }">
        <pure-table
          ref="tableRef"
          row-key="code"
          align-whole="center"
          showOverflowTooltip
          table-layout="fixed"
          :loading="loading"
          :size="size"
          :height="tableHeight"
          :data="filteredList"
          :columns="dynamicColumns"
          :header-cell-style="{
            background: 'var(--el-fill-color-light)',
            color: 'var(--el-text-color-primary)'
          }"
        >
          <template #operation="{ row }">
            <TaskActions :row="row" :size="size" />
          </template>

          <template #empty>
            <el-empty :image-size="80" description="暂无数据">
              <el-button
                type="primary"
                :icon="useRenderIcon(RiRefreshLine)"
                @click="onSearch"
              >
                重新加载
              </el-button>
            </el-empty>
          </template>
        </pure-table>
      </template>
    </PureTableBar>
  </div>
</template>

<style lang="scss" scoped>
.task-cards {
  display: grid;
  gap: 12px;
  padding: 16px;
  overflow-wrap: anywhere;
  background: var(--el-bg-color);
  border-radius: 8px;

  article {
    display: grid;
    gap: 6px;
    padding-top: 14px;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  small {
    color: var(--el-text-color-secondary);
  }

  p {
    font-size: 14px;
    line-height: 1.5;
    color: var(--el-text-color-regular);
  }

  header,
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    justify-content: space-between;
  }

  footer {
    justify-content: flex-end;
  }
}

:deep(.el-dropdown-menu__item i) {
  margin: 0;
}
</style>
