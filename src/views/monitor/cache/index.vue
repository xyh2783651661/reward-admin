<script setup lang="ts">
import { ref } from "vue";
import { useCache } from "./hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import Delete from "~icons/ep/delete";
import View from "~icons/ep/view";

defineOptions({ name: "CacheManage" });

const tableRef = ref();

const {
  form,
  loading,
  columns,
  dataList,
  pagination,
  selectedNum,
  searchFields,
  onSearch,
  resetForm,
  onViewValue,
  onDeleteKey,
  onbatchDel,
  onClearAll,
  handleSizeChange,
  onSelectionCancel,
  handleCurrentChange,
  handleSelectionChange
} = useCache(tableRef);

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

    <!-- 表格 -->
    <PureTableBar :columns="columns" @refresh="onSearch">
      <template #buttons>
        <el-button
          v-perms="'monitor:cache:clear'"
          type="danger"
          :icon="useRenderIcon('ri:delete-bin-line')"
          @click="onClearAll"
        >
          清空全部缓存
        </el-button>
      </template>
      <template v-slot="{ size, dynamicColumns }">
        <div
          v-show="selectedNum > 0"
          v-motion-fade
          class="bg-[var(--el-fill-color-light)] w-full h-[46px] mb-2 pl-4 flex items-center"
        >
          <div class="flex-auto">
            <span
              style="font-size: var(--el-font-size-base)"
              class="text-[rgba(42,46,54,0.5)] dark:text-[rgba(220,220,242,0.5)]"
            >
              已选 {{ selectedNum }} 项
            </span>
            <el-button type="primary" text @click="onSelectionCancel">
              取消选择
            </el-button>
          </div>
          <el-popconfirm title="是否确认删除选中缓存？" @confirm="onbatchDel">
            <template #reference>
              <el-button
                v-perms="'monitor:cache:delete'"
                type="danger"
                text
                class="mr-1!"
              >
                批量删除
              </el-button>
            </template>
          </el-popconfirm>
        </div>
        <pure-table
          ref="tableRef"
          row-key="key"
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
            <span v-if="row.protectedKey">受保护</span>
            <template v-else>
              <el-button
                class="reset-margin"
                link
                type="primary"
                :size="size"
                :icon="useRenderIcon(View)"
                @click="onViewValue(row)"
              >
                查看
              </el-button>
              <el-popconfirm
                :title="`是否确认删除「${row.key}」？`"
                @confirm="onDeleteKey(row)"
              >
                <template #reference>
                  <el-button
                    v-perms="'monitor:cache:delete'"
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
          </template>
        </pure-table>
      </template>
    </PureTableBar>
  </div>
</template>
