import { menuChanges } from "./review";
import { confirmChanges } from "@/components/ReChangeHistory/confirm";
import ReStatusTag from "@/components/ReStatusTag/index.vue";
import { getErrorMessage } from "@/utils/error";
import { RA_DIALOG_WIDTH } from "@/constants";
import editForm from "../form.vue";
import { message } from "@/utils/message";
import { addDialog } from "@/components/ReDialog";
import ReMenuTree from "@/components/ReMenuTree/index.vue";
import { AssignPanel } from "@/components/ReAssign";
import { deviceDetection } from "@pureadmin/utils";
import type { PaginationProps } from "@pureadmin/table";
import {
  getRolePage,
  addRole,
  updateRole,
  deleteRole,
  getMenuTree,
  getRoleDetail,
  assignRoleMenus,
  getRoleOptions,
  type SysRoleVo,
  type SysRoleReq,
  type SysMenuVo
} from "@/api/rbac";
import { h, reactive, ref, onMounted, computed } from "vue";
import type { SearchField } from "@/components/ReSearchBar/types";

export function useRole() {
  const formRef = ref();
  const loading = ref(true);
  const dataList = ref<SysRoleVo[]>([]);
  const menuTree = ref<SysMenuVo[]>([]);
  const statusOptions = ref<Array<{ value: any; label: string }>>([]);

  const form = reactive<SysRoleReq>({
    roleName: "",
    roleCode: "",
    status: undefined,
    current: 1,
    size: 10
  });

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: 10,
    currentPage: 1,
    background: true
  });

  const columns: TableColumnList = [
    { label: "角色编码", prop: "roleCode", minWidth: 120 },
    { label: "角色名称", prop: "roleName", minWidth: 120 },
    {
      label: "状态",
      prop: "status",
      width: 90,
      cellRenderer: ({ row }) => <ReStatusTag active={row.status === 1} />
    },
    { label: "备注", prop: "remark", minWidth: 160 },
    { label: "创建时间", prop: "createdTime", minWidth: 160 },
    { label: "操作", fixed: "right", width: 266, slot: "operation" }
  ];

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    try {
      const { data } = await getRolePage(form);
      if (searchId !== latestSearchId) return;
      dataList.value = data.records ?? [];
      pagination.total = data.total;
      pagination.pageSize = data.size;
      pagination.currentPage = data.current;
    } catch {
      if (searchId !== latestSearchId) return;
      dataList.value = [];
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  const resetForm = formEl => {
    if (!formEl) return;
    formEl.resetFields();
    form.current = 1;
    onSearch();
  };

  // 搜索区字段配置：3 项一行平铺
  const searchFields = computed<SearchField[]>(() => [
    { prop: "roleName", label: "角色名称", type: "input" },
    { prop: "roleCode", label: "角色编码", type: "input" },
    {
      prop: "status",
      label: "状态",
      type: "select",
      width: "sm",
      options: statusOptions.value
    }
  ]);

  async function loadMenuTree() {
    const { code, data, msg } = await getMenuTree();
    if (code !== 200 || !data?.length)
      throw new Error(msg || "没有可分配的菜单");
    menuTree.value = data;
  }

  function openDialog(title = "新增", row?: SysRoleVo) {
    const isEdit = title !== "新增" && row?.id !== undefined;
    const formInline: SysRoleReq = isEdit
      ? {
          id: row.id,
          roleCode: row.roleCode,
          roleName: row.roleName,
          status: row.status ?? 1,
          remark: row.remark ?? ""
        }
      : {
          roleCode: "",
          roleName: "",
          status: 1,
          remark: ""
        };

    addDialog({
      title: `${title}角色`,
      props: {
        formInline
      },
      width: RA_DIALOG_WIDTH.md,
      draggable: true,
      fullscreen: deviceDetection(),
      fullscreenIcon: true,
      closeOnClickModal: false,
      sureBtnLoading: true,
      contentRenderer: () =>
        h(editForm, {
          ref: formRef,
          formInline
        }),
      beforeSure: async (done, { options, closeLoading }) => {
        const FormRef = formRef.value?.getRef();
        const curData = options.props.formInline as SysRoleReq;

        if (!FormRef) {
          closeLoading();
          return;
        }

        FormRef.validate(async (valid: boolean) => {
          if (!valid) {
            closeLoading();
            return;
          }

          try {
            const result = isEdit
              ? await updateRole(curData)
              : await addRole(curData);

            if (result.code !== 200) {
              throw new Error(result.msg || `${title}失败`);
            }

            message(`${title}角色成功`, { type: "success" });
            done();
            await onSearch();
          } catch (error) {
            closeLoading();
            message(
              error instanceof Error && error.message
                ? error.message
                : `${title}失败`,
              { type: "error" }
            );
          }
        });
      }
    });
  }

  async function openPerm(row: SysRoleVo) {
    try {
      await loadMenuTree();
      const { data: detail } = await getRoleDetail(row.id);

      /**
       * 已授权的菜单 id（含联动模式下自动计入的半选父级），
       * 由弹窗内的 ReMenuTree 通过 v-model 实时回写，点确定时直接提交。
       */
      if (!Array.isArray(detail?.menuIds))
        throw new Error("未能加载原有授权，请刷新重试");
      const originalMenuIds = [...detail.menuIds];
      const checkedIds = ref<number[]>([...originalMenuIds]);

      addDialog({
        title: `分配菜单权限（${row.roleName}）`,
        width: RA_DIALOG_WIDTH.lg,
        draggable: true,
        fullscreen: deviceDetection(),
        fullscreenIcon: true,
        closeOnClickModal: false,
        sureBtnLoading: true,
        contentRenderer: () =>
          h(
            AssignPanel,
            {
              subjectLabel: "角色",
              subjectName: row.roleName,
              subjectMeta: row.roleCode,
              targetLabel: "菜单权限",
              selectedCount: checkedIds.value.length
            },
            () =>
              h(ReMenuTree, {
                data: menuTree.value,
                modelValue: checkedIds.value,
                maxHeight: "420px",
                "onUpdate:modelValue": (value: number[]) => {
                  checkedIds.value = value;
                }
              })
          ),
        beforeSure: async (done, { closeLoading }) => {
          try {
            const menuIds = [...checkedIds.value];
            const { added, removed } = menuChanges(
              menuTree.value,
              originalMenuIds,
              menuIds
            );
            if (!added.length && !removed.length) {
              message("没有需要保存的权限改动", { type: "info" });
              closeLoading();
              return;
            }
            const changes = [
              `新增 ${added.length} 项，移除 ${removed.length} 项`,
              ...added.map(label => "＋ " + label),
              ...removed.map(label => "－ " + label)
            ];
            if (
              !(await confirmChanges(
                `核对授权 · ${row.roleName}`,
                changes,
                menuIds.length ? "确认授权" : "确认清空全部权限"
              ))
            ) {
              closeLoading();
              return;
            }
            const result = await assignRoleMenus({
              roleId: row.id,
              originalMenuIds,
              menuIds
            });

            if (result.code !== 200) {
              throw new Error(result.msg || "权限保存失败");
            }

            message("权限保存成功", { type: "success" });
            done();
          } catch (error) {
            closeLoading();
            message(
              error instanceof Error && error.message
                ? error.message
                : "权限保存失败",
              { type: "error" }
            );
          }
        }
      });
    } catch (error) {
      message(
        error instanceof Error && error.message
          ? error.message
          : "加载权限数据失败",
        { type: "error" }
      );
    }
  }

  async function handleDelete(row: SysRoleVo) {
    try {
      const result = await deleteRole(row.id);
      if (result.code !== 200) {
        throw new Error(result.msg || "删除失败");
      }
      message("删除成功", { type: "success" });
      await onSearch();
    } catch (error) {
      message(
        error instanceof Error && error.message ? error.message : "删除失败",
        { type: "error" }
      );
    }
  }

  function handleSizeChange(val: number) {
    form.size = val;
    form.current = 1;
    onSearch();
  }
  function handleCurrentChange(val: number) {
    form.current = val;
    onSearch();
  }

  async function loadRoleOptions() {
    try {
      const { data } = await getRoleOptions();
      statusOptions.value = data?.statusOptions ?? [];
    } catch (e) {
      message(getErrorMessage(e, "加载角色状态选项失败"), { type: "error" });
    }
  }

  onMounted(() => {
    loadRoleOptions();
  });

  void onSearch();

  return {
    form,
    loading,
    columns,
    dataList,
    pagination,
    statusOptions,
    searchFields,
    onSearch,
    resetForm,
    openDialog,
    openPerm,
    handleDelete,
    handleSizeChange,
    handleCurrentChange
  };
}
