import { ElMessageBox } from "element-plus";
import { resultData, getErrorMessage } from "@/utils/error";
import { RA_DIALOG_WIDTH } from "@/constants";
import Detail from "./detail.vue";
import { message } from "@/utils/message";
import { addDialog } from "@/components/ReDialog";
import type { PaginationProps } from "@pureadmin/table";
import { type Ref, reactive, ref, onMounted, toRaw, computed } from "vue";
import type { SearchField } from "@/components/ReSearchBar/types";
import {
  getCacheKeys,
  getCacheValue,
  deleteCacheKey,
  clearAllCache
} from "@/api/system";
import type { CacheKeyItem } from "./utils/types";

export function useCache(tableRef: Ref) {
  const form = reactive({
    pattern: "",
    current: 1,
    size: 10
  });
  const dataList = ref<CacheKeyItem[]>([]);
  const loading = ref(true);
  const selectedNum = ref(0);

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: 10,
    currentPage: 1,
    background: true
  });

  const columns: TableColumnList = [
    {
      label: "勾选列",
      type: "selection",
      fixed: "left",
      selectable: (row: CacheKeyItem) => !row.protectedKey,
      reserveSelection: true
    },
    { label: "缓存 Key", prop: "key", minWidth: 300 },
    {
      label: "TTL (秒)",
      prop: "ttl",
      minWidth: 120,
      cellRenderer: ({ row }) => (row.ttl === -1 ? "永不过期" : row.ttl)
    },
    { label: "数据类型", prop: "type", minWidth: 100 },
    {
      label: "占用内存",
      prop: "size",
      minWidth: 120,
      cellRenderer: ({ row }) => (row.size ? formatSize(row.size) : "-")
    },
    { label: "操作", fixed: "right", width: 160, slot: "operation" }
  ];

  function formatSize(bytes: number): string {
    if (bytes === 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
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

  function handleSelectionChange(val) {
    selectedNum.value = val.length;
    tableRef.value.setAdaptive();
  }

  function onSelectionCancel() {
    selectedNum.value = 0;
    tableRef.value.getTableRef().clearSelection();
  }

  const busy = ref(false);
  async function guarded(action: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    try {
      await action();
    } catch (e) {
      message(getErrorMessage(e, "缓存操作失败，请刷新状态后重试"), {
        type: "error"
      });
    } finally {
      busy.value = false;
    }
  }
  function onViewValue(row: CacheKeyItem) {
    if (row.protectedKey) return;
    return guarded(async () => {
      const data = resultData(await getCacheValue(row.key));
      addDialog({
        title: "缓存预览 · " + row.key,
        width: RA_DIALOG_WIDTH.lg,
        hideFooter: true,
        contentRenderer: () => Detail,
        props: { data, cacheKey: row.key }
      });
    });
  }
  function onDeleteKey(row: CacheKeyItem) {
    if (row.protectedKey) return;
    return guarded(async () => {
      resultData(await deleteCacheKey(row.key));
      message("已删除缓存", { type: "success" });
      await onSearch();
    });
  }
  function onbatchDel() {
    return guarded(async () => {
      const rows: CacheKeyItem[] = tableRef.value
        .getTableRef()
        .getSelectionRows();
      const keys = rows.filter(r => !r.protectedKey);
      let failed = 0;
      for (const r of keys) {
        try {
          resultData(await deleteCacheKey(r.key));
        } catch {
          failed++;
        }
      }
      message(
        "已删除 " + (keys.length - failed) + " 条，失败 " + failed + " 条",
        { type: failed ? "warning" : "success" }
      );
      onSelectionCancel();
      await onSearch();
    });
  }
  function onClearAll() {
    return guarded(async () => {
      const confirmed = await ElMessageBox.confirm(
        "此操作会清空整个缓存实例，可能使在线用户退出并影响正在执行的任务。无法撤销。",
        "确认清空全部缓存？",
        {
          type: "warning",
          confirmButtonText: "确认清空",
          cancelButtonText: "取消",
          closeOnClickModal: false
        }
      ).then(
        () => true,
        () => false
      );
      if (!confirmed) return;
      resultData(await clearAllCache());
      message("已清空所有缓存", { type: "success" });
      onSelectionCancel();
      await onSearch();
    });
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    try {
      const data = resultData(await getCacheKeys(toRaw(form)));
      if (searchId !== latestSearchId) return;
      dataList.value = data.records;
      pagination.total = data.total;
      pagination.pageSize = data.size;
      pagination.currentPage = data.current;
    } catch (e) {
      if (searchId !== latestSearchId) return;
      dataList.value = [];
      pagination.total = 0;
      message(getErrorMessage(e, "缓存列表加载失败"), { type: "error" });
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  const resetForm = (formEl: any) => {
    if (!formEl) return;
    formEl.resetFields();
    form.current = 1;
    onSearch();
  };

  // 搜索区字段配置：仅 Key 模式一项
  const searchFields = computed<SearchField[]>(() => [
    {
      prop: "pattern",
      label: "Key 模式",
      type: "input",
      placeholder: "如 system:*"
    }
  ]);

  onMounted(() => {
    onSearch();
  });

  return {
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
  };
}
