<script setup lang="ts">
import { ref } from "vue";
import { useSystemLog as useRole } from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import LocationQuality from "./LocationQuality.vue";
import { useTableViewport } from "@/hooks/useTableViewport";
import FailureGroups from "./FailureGroups.vue";
import ReTableEmpty from "@/components/ReTableEmpty/index.vue";
import View from "~icons/ep/view";
import ExportCenter from "./ExportCenter.vue";

defineOptions({
  name: "SystemLog"
});

const { tableRef, tableHeight, pager } = useTableViewport();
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
  showLocations,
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
    <el-tag
      v-if="form.effectiveOnly"
      closable
      @close="
        form.effectiveOnly = false;
        handleSearch();
      "
      >已排除轮询请求 · {{ form.requestTime?.join(" 至 ") }}</el-tag
    >
    <LocationQuality
      :status="form.locationStatus"
      :range="form.requestTime"
      @inspect="showLocations"
      @clear="resetForm(null)"
    />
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
        <ExportCenter :filters="form" />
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
          :height="tableHeight"
          :data="dataList"
          :columns="dynamicColumns"
          :pagination="{ ...pagination, ...pager, size }"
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
              class="reset-margin outline-hidden!"
              link
              type="primary"
              :size="size"
              :icon="useRenderIcon(View)"
              @click="onDetail(row)"
            >
              {{ row.metadataOnly ? "审计" : row.hasDetail ? "详情" : "摘要" }}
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
