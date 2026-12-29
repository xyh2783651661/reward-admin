<script setup lang="ts">
import { ref, computed } from "vue";
import { useTableViewport } from "@/hooks/useTableViewport";
import ReChangeHistory from "@/components/ReChangeHistory/index.vue";
import { useUserStoreHook } from "@/store/modules/user";
import { useSystemConfig } from "./utils/hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import Delete from "~icons/ep/delete";
import EditPen from "~icons/ep/edit-pen";
import AddFill from "~icons/ri/add-circle-line";
import HugeiconsDownload01 from "~icons/hugeicons/download-01";

const { tableRef, tableHeight, pager } = useTableViewport();
const historyDrawer = ref<InstanceType<typeof ReChangeHistory>>();
const admin = computed(() => useUserStoreHook().roles.includes("admin"));

defineOptions({
  name: "SystemConfig"
});

const {
  form,
  searchFields,
  loading,
  columns,
  dataList,
  pagination,
  onSearch,
  resetForm,
  openDialog,
  handleDelete,
  handleSizeChange,
  handleCurrentChange,
  handleSelectionChange,
  exportLoading,
  exportExcel
} = useSystemConfig();

function handleSearch() {
  form.current = 1;
  onSearch();
}
</script>

<template>
  <div class="main">
    <ReSearchBar
      v-model="form"
      :fields="searchFields"
      :loading="loading"
      @search="handleSearch"
      @reset="resetForm"
    />

    <PureTableBar title="系统配置管理" :columns="columns" @refresh="onSearch">
      <template #buttons>
        <el-button
          v-perms="'config:systemConfig:add'"
          type="primary"
          :icon="useRenderIcon(AddFill)"
          @click="openDialog()"
        >
          新增配置
        </el-button>
        <el-button
          v-perms="'config:systemConfig:export'"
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
          align-whole="center"
          showOverflowTooltip
          table-layout="auto"
          :loading="loading"
          :size="size"
          :height="tableHeight"
          :data="dataList"
          :columns="dynamicColumns"
          :pagination="{ ...pagination, ...pager, size }"
          :header-cell-style="{
            background: 'var(--el-fill-color-light)',
            color: 'var(--el-text-color-primary)'
          }"
          @selection-change="handleSelectionChange"
          @page-size-change="handleSizeChange"
          @page-current-change="handleCurrentChange"
        >
          <template #operation="{ row }">
            <el-button
              v-perms="'config:systemConfig:edit'"
              class="reset-margin"
              link
              type="primary"
              :size="size"
              :icon="useRenderIcon(EditPen)"
              @click="openDialog('修改', row)"
            >
              修改
            </el-button>
            <el-button
              v-if="admin"
              class="reset-margin"
              link
              type="primary"
              :size="size"
              @click="
                historyDrawer?.open('SYSTEM_CONFIG', row.id, row.configKey)
              "
              >记录</el-button
            >
            <el-popconfirm
              :title="`是否确认删除「${row.configKey}」？`"
              @confirm="handleDelete(row)"
            >
              <template #reference>
                <el-button
                  v-perms="'config:systemConfig:delete'"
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
    <ReChangeHistory v-if="admin" ref="historyDrawer" />
  </div>
</template>
