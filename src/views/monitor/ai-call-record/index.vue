<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAiCallRecord } from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import ReTableEmpty from "@/components/ReTableEmpty/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import View from "~icons/ep/view";
import HugeiconsDownload01 from "~icons/hugeicons/download-01";

defineOptions({
  name: "AiCallRecord"
});

const tableRef = ref();

const {
  form,
  loading,
  loadError,
  isFiltered,
  clearFilters,
  columns,
  dataList,
  pagination,
  searchFields,
  onSearch,
  onDetail,
  resetForm,
  exportExcel,
  exportLoading,
  handleSizeChange,
  handleCurrentChange
} = useAiCallRecord(tableRef);

function handleSearch() {
  form.current = 1;
  onSearch();
}

onMounted(() => {
  onSearch();
});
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

    <PureTableBar title="AI 调用记录" :columns="columns" @refresh="onSearch">
      <template #buttons>
        <el-button
          v-perms="'monitor:aiCallRecord:export'"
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
          table-layout="fixed"
          adaptive
          showOverflowTooltip
          :adaptiveConfig="{ offsetBottom: 108 }"
          :loading="loading"
          :size="size"
          :data="dataList"
          :columns="dynamicColumns"
          :pagination="{ ...pagination, size }"
          :header-cell-style="{
            background: 'var(--el-fill-color-light)',
            color: 'var(--el-text-color-primary)'
          }"
          @page-size-change="handleSizeChange"
          @page-current-change="handleCurrentChange"
        >
          <template #empty>
            <ReTableEmpty
              :error="loadError"
              :filtered="isFiltered"
              @retry="onSearch"
              @reset="clearFilters"
            />
          </template>
          <template #operation="{ row }">
            <el-button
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
