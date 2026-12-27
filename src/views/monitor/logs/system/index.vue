<script setup lang="ts">
import { ref } from "vue";
import { useSystemLog as useRole } from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import FailureGroups from "./FailureGroups.vue";
import ReTableEmpty from "@/components/ReTableEmpty/index.vue";
import View from "~icons/ep/view";
import HugeiconsDownload01 from "~icons/hugeicons/download-01";

defineOptions({
  name: "SystemLog"
});

const tableRef = ref();
const groups = ref<InstanceType<typeof FailureGroups>>();

const {
  form,
  loading,
  loadError,
  columns,
  dataList,
  pagination,
  searchFields,
  onSearch,
  onDetail,
  resetForm,
  exportExcel,
  exportLoading,
  exportDetailExcel,
  exportDetailLoading,
  handleSizeChange,
  handleCellDblclick,
  handleCurrentChange
} = useRole(tableRef);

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

    <FailureGroups ref="groups" :filters="form" @detail="onDetail" />
    <PureTableBar title="访问日志" :columns="columns" @refresh="onSearch">
      <template #buttons>
        <el-button type="danger" plain @click="groups?.open()"
          >失败聚合</el-button
        >
        <el-button
          type="primary"
          :loading="exportLoading"
          :icon="useRenderIcon(HugeiconsDownload01)"
          @click="exportExcel"
        >
          导出
        </el-button>
        <el-tooltip
          content="额外包含完整请求参数、请求体、响应体与异常堆栈；单次最多 1000 条，超过请缩小时间范围"
          placement="top"
        >
          <el-button
            type="primary"
            plain
            :loading="exportDetailLoading"
            :icon="useRenderIcon(HugeiconsDownload01)"
            @click="exportDetailExcel"
          >
            导出详情
          </el-button>
        </el-tooltip>
      </template>
      <template v-slot="{ size, dynamicColumns }">
        <pure-table
          ref="tableRef"
          row-key="id"
          align-whole="center"
          showOverflowTooltip
          table-layout="fixed"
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
          @page-size-change="handleSizeChange"
          @page-current-change="handleCurrentChange"
          @cell-dblclick="handleCellDblclick"
        >
          <template #empty
            ><ReTableEmpty :error="loadError" @retry="onSearch"
          /></template>
          <template #operation="{ row }">
            <el-button
              v-if="row.hasDetail"
              class="reset-margin outline-hidden!"
              link
              type="primary"
              :size="size"
              :icon="useRenderIcon(View)"
              @click="onDetail(row)"
            >
              详情
            </el-button>
          </template>
        </pure-table>
      </template>
    </PureTableBar>
  </div>
</template>

<style lang="scss" scoped>
:deep(.el-dropdown-menu__item i) {
  margin: 0;
}
</style>
