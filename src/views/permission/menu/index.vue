<script setup lang="ts">
import { useTableViewport } from "@/hooks/useTableViewport";
import ReTableEmpty from "@/components/ReTableEmpty/index.vue";
import LayoutReview from "./LayoutReview.vue";
import { useMenu } from "./utils/hook";
import { PureTableBar } from "@/components/RePureTableBar";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import Delete from "~icons/ep/delete";
import EditPen from "~icons/ep/edit-pen";
import Refresh from "~icons/ep/refresh";
import AddFill from "~icons/ri/add-circle-line";
import HugeiconsDownload01 from "~icons/hugeicons/download-01";

defineOptions({ name: "SysMenu" });

const { tableRef, tableHeight } = useTableViewport();
function getTable() {
  return (
    tableRef.value as { getTableRef?: () => any } | undefined
  )?.getTableRef?.();
}

const {
  loading,
  loadError,
  exportLoading,
  columns,
  dataList,
  expandedKeys,
  onSearch,
  exportExcel,
  openDialog,
  handleDelete
} = useMenu();
</script>

<template>
  <div class="main">
    <LayoutReview :tree="dataList" :loading="loading" @refresh="onSearch" />
    <PureTableBar
      title="菜单管理"
      :columns="columns"
      :tableRef="getTable()"
      @refresh="onSearch"
    >
      <template #buttons>
        <el-button
          v-perms="'permission:menu:add'"
          type="primary"
          :icon="useRenderIcon(AddFill)"
          @click="openDialog()"
        >
          新增菜单
        </el-button>
        <el-button
          v-perms="'permission:menu:export'"
          type="primary"
          :loading="exportLoading"
          :icon="useRenderIcon(HugeiconsDownload01)"
          @click="exportExcel"
        >
          导出
        </el-button>
      </template>
      <template v-slot="{ size, dynamicColumns }">
        <pure-table
          ref="tableRef"
          row-key="id"
          align-whole="left"
          showOverflowTooltip
          class="menu-tree-table"
          :indent="28"
          :expand-row-keys="expandedKeys"
          :row-class-name="
            ({ row }) => (row.menuType === 2 ? 'menu-button-row' : '')
          "
          :loading="loading"
          :size="size"
          :height="tableHeight"
          :data="dataList"
          :columns="dynamicColumns"
          :tree-props="{
            children: 'children',
            hasChildren: 'hasChildren',
            checkStrictly: false
          }"
          :header-cell-style="{
            background: 'var(--el-fill-color-light)',
            color: 'var(--el-text-color-primary)'
          }"
        >
          <template #empty
            ><ReTableEmpty :error="loadError" @retry="onSearch"
          /></template>
          <template #operation="{ row }">
            <el-button
              v-perms="'permission:menu:edit'"
              class="reset-margin"
              link
              type="primary"
              :size="size"
              :icon="useRenderIcon(EditPen)"
              @click="openDialog('修改', row)"
            >
              修改
            </el-button>
            <el-popconfirm
              :title="`是否确认删除「${row.menuName}」？`"
              @confirm="handleDelete(row)"
            >
              <template #reference>
                <el-button
                  v-perms="'permission:menu:delete'"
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
          </template>
        </pure-table>
      </template>
    </PureTableBar>
  </div>
</template>

<style scoped>
:deep(.menu-tree-table .el-table__expand-icon) {
  margin-right: 6px;
}

:deep(.menu-tree-table .el-table__placeholder) {
  width: 20px;
}

:deep(.menu-tree-table .menu-button-row > td) {
  background: var(--el-fill-color-lighter);
}
</style>
