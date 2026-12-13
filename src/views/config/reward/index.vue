<script setup lang="ts">
import { useRewardConfig } from "./utils/hook";
import { ref } from "vue";
import RuleVersionPanel from "./components/RuleVersionPanel.vue";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import Delete from "~icons/ep/delete";
import EditPen from "~icons/ep/edit-pen";
import AddFill from "~icons/ri/add-circle-line";
import HugeiconsDownload01 from "~icons/hugeicons/download-01";

defineOptions({
  name: "Reward"
});

const tableRef = ref();
const versionPanel = ref<InstanceType<typeof RuleVersionPanel>>();

const {
  form,
  loading,
  exportLoading,
  searchFields,
  columns,
  dataList,
  pagination,
  onSearch,
  exportExcel,
  resetForm,
  openDialog,
  handleDelete,
  handleSizeChange,
  handleCurrentChange,
  handleSelectionChange
} = useRewardConfig();

function handleSearch() {
  form.current = 1;
  onSearch();
}
</script>

<template>
  <div class="main">
    <el-alert class="mb-4" type="info" :closable="false" show-icon>
      列表展示当前草稿。新增、修改、删除和启停不会立即生效。请到「版本与试算」查看半年奖励变化，再正式发布。
    </el-alert>
    <RuleVersionPanel ref="versionPanel" @closed="onSearch" />
    <ReSearchBar
      v-model="form"
      :fields="searchFields"
      :loading="loading"
      @search="handleSearch"
      @reset="resetForm"
    />

    <PureTableBar
      title="奖励配置"
      class="w-full"
      :columns="columns"
      @refresh="onSearch"
    >
      <template #buttons>
        <el-button
          v-perms="'config:reward:publish'"
          type="primary"
          :icon="useRenderIcon(AddFill)"
          @click="openDialog()"
        >
          新增配置
        </el-button>
        <el-button
          v-perms="'config:reward:version'"
          type="warning"
          @click="versionPanel?.open()"
        >
          版本与试算
        </el-button>
        <el-button
          v-perms="'config:reward:export'"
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
          adaptive
          :adaptiveConfig="{ offsetBottom: 108 }"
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
          <template #operation="{ row }">
            <el-button
              v-perms="'config:reward:publish'"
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
              :title="`是否确认删除「${row.rewardKey}」？`"
              @confirm="handleDelete(row)"
            >
              <template #reference>
                <el-button
                  v-perms="'config:reward:publish'"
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
