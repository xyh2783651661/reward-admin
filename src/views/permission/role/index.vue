<script setup lang="ts">
import { ref, computed } from "vue";
import { useTableViewport } from "@/hooks/useTableViewport";
import ReChangeHistory from "@/components/ReChangeHistory/index.vue";
import { useUserStoreHook } from "@/store/modules/user";
import { useRole } from "./utils/hook";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";

import Delete from "~icons/ep/delete";
import EditPen from "~icons/ep/edit-pen";
import Menu from "~icons/ep/menu";
import AddFill from "~icons/ri/add-circle-line";

const { tableRef, tableHeight, pager } = useTableViewport();
const historyDrawer = ref<InstanceType<typeof ReChangeHistory>>();
const admin = computed(() => useUserStoreHook().roles.includes("admin"));

defineOptions({ name: "SysRole" });

const {
  form,
  loading,
  columns,
  dataList,
  pagination,
  searchFields,
  onSearch,
  resetForm,
  openDialog,
  openPerm,
  handleDelete,
  handleSizeChange,
  handleCurrentChange
} = useRole();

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

    <PureTableBar title="角色管理" :columns="columns" @refresh="onSearch">
      <template #buttons>
        <el-button
          v-perms="'permission:role:add'"
          type="primary"
          :icon="useRenderIcon(AddFill)"
          @click="openDialog()"
        >
          新增角色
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
        >
          <template #operation="{ row }">
            <el-button
              v-perms="'permission:role:edit'"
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
              v-perms="'permission:role:perm'"
              class="reset-margin"
              link
              type="primary"
              :size="size"
              :icon="useRenderIcon(Menu)"
              @click="openPerm(row)"
            >
              权限
            </el-button>
            <el-button
              v-if="admin"
              class="reset-margin"
              link
              type="primary"
              :size="size"
              @click="historyDrawer?.open('ROLE_MENU', row.id, row.roleName)"
              >记录</el-button
            >
            <el-popconfirm
              :title="`是否确认删除「${row.roleName}」？`"
              @confirm="handleDelete(row)"
            >
              <template #reference>
                <el-button
                  v-perms="'permission:role:delete'"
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
