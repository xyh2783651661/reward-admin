<script setup lang="ts">
import { useMailLog } from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import AntDesignMailOutlined from "~icons/ant-design/mail-outlined";
import HugeiconsDownload01 from "~icons/hugeicons/download-01";

defineOptions({
  name: "MailLog"
});

const {
  form,
  loading,
  loadError,
  columns,
  dataList,
  pagination,
  searchFields,
  onSearch,
  resetForm,
  exportExcel,
  exportLoading,
  handleSizeChange,
  handleCurrentChange,
  onDetail
} = useMailLog();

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

    <el-alert
      v-if="loadError && !loading"
      type="error"
      :title="loadError"
      :closable="false"
      ><el-button @click="onSearch">重试</el-button></el-alert
    >
    <el-tag
      v-if="form.createdTimeRange?.length"
      closable
      @close="
        form.createdTimeRange = [];
        handleSearch();
      "
      >创建时间 {{ form.createdTimeRange.join(" 至 ") }}</el-tag
    >
    <PureTableBar title="邮件发送记录" :columns="columns" @refresh="onSearch">
      <template #buttons>
        <el-button
          v-perms="'monitor:mailLog:export'"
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
          row-key="id"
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
          @page-size-change="handleSizeChange"
          @page-current-change="handleCurrentChange"
        >
          <template #operation="{ row }">
            <el-button
              v-if="row.id"
              class="reset-margin outline-hidden!"
              link
              type="primary"
              :size="size"
              :icon="useRenderIcon(AntDesignMailOutlined)"
              @click="onDetail(row)"
            >
              邮件详情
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
