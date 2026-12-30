import { resultData } from "@/utils/error";
import { useListQuerySync } from "@/hooks/useListQuerySync";
import { message } from "@/utils/message";
import { getErrorMessage } from "@/utils/error";

import type { PaginationProps } from "@pureadmin/table";
import { RA_PAGINATION } from "@/constants";
import { reactive, ref, toRaw, onMounted } from "vue";

interface ApiResult {
  code: number;
  msg: string;
}

interface PageData<T = any> {
  records: T[];
  total: number;
  size: number;
  current: number;
}

interface PageResult<T = any> extends ApiResult {
  data: PageData<T>;
}

export interface CrudTableConfig<TForm extends Record<string, any>> {
  searchApi: (params: any) => Promise<PageResult>;
  deleteApi: (id: number | string, row?: any) => Promise<ApiResult>;
  defaultForm: TForm;
  queryKeys?: string[];
  deleteMessage?: (row: any) => string;
  onDeleteSuccess?: (row: any) => void;
}

export type CrudForm<TForm> = TForm & { current: number; size: number };

export function useCrudTable<TForm extends Record<string, any>>(
  config: CrudTableConfig<TForm>
) {
  const form = reactive({
    ...config.defaultForm,
    current: 1,
    size: 10
  }) as CrudForm<TForm>;

  const dataList = ref<any[]>([]);
  const loading = ref(true);
  const loadError = ref("");
  const pagination = reactive<PaginationProps>({
    total: 0,
    currentPage: 1,
    ...RA_PAGINATION,
    // 克隆 pageSizes，避免多页面共享同一可变数组引用
    pageSizes: [...RA_PAGINATION.pageSizes]
  });

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;
  const query = config.queryKeys?.length
    ? useListQuerySync(form as Record<string, unknown>, {
        keys: [...config.queryKeys, "current", "size"],
        numberKeys: config.queryKeys.filter(key => key === "userId"),
        onExternalChange: onSearch
      })
    : undefined;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    try {
      query?.syncToUrl();
      const data = resultData(await config.searchApi({ ...toRaw(form) }));
      if (!Array.isArray(data?.records)) throw new Error("列表数据不完整");
      if (searchId !== latestSearchId) return;
      loadError.value = "";
      dataList.value = data?.records ?? [];
      pagination.total = data?.total ?? 0;
      pagination.pageSize = data?.size ?? 10;
      pagination.currentPage = data?.current ?? 1;
    } catch (error) {
      if (searchId !== latestSearchId) return;
      dataList.value = [];
      pagination.total = 0;
      loadError.value = getErrorMessage(error, "加载数据失败");
      message(loadError.value, { type: "error" });
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  function resetForm(formEl: any) {
    if (!formEl) return;
    formEl.resetFields();
    Object.assign(form, config.defaultForm);
    form.current = 1;
    onSearch();
  }

  function handleDelete(row: any) {
    config
      .deleteApi(row.id, row)
      .then(r => {
        if (r.code === 200) {
          const msg = config.deleteMessage
            ? config.deleteMessage(row)
            : `已删除ID为${row.id}的数据`;
          message(msg, { type: "success" });
          // 末页仅剩一条被删除时回退一页，避免停留在空白页
          if (dataList.value.length === 1 && form.current > 1) {
            form.current -= 1;
          }
        } else {
          message(r.msg || "删除失败", { type: "error" });
        }
      })
      .catch(error => {
        message(getErrorMessage(error, "删除失败，请稍后重试"), {
          type: "error"
        });
      })
      .finally(() => {
        onSearch();
        config.onDeleteSuccess?.(row);
      });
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

  function handleSelectionChange(_val: any) {}

  onMounted(() => {
    onSearch();
  });

  return {
    form,
    loading,
    loadError,
    dataList,
    pagination,
    onSearch,
    resetForm,
    handleDelete,
    handleSizeChange,
    handleCurrentChange,
    handleSelectionChange
  };
}
