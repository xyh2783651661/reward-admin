import { RA_DIALOG_WIDTH } from "@/constants";
import dayjs from "dayjs";
import editForm from "./form.vue";
import { message } from "@/utils/message";
import { addDialog } from "@/components/ReDialog";
import type { FormItemProps } from "./utils/types";
import { deviceDetection } from "@pureadmin/utils";
import {
  getLoveRecordPage,
  deleteLoveRecord,
  addLoveRecord,
  updateLoveRecord
} from "@/api/love";
import { type Ref, ref, h } from "vue";
import type { PaginationProps } from "@pureadmin/table";
import { reactive, toRaw, onMounted, computed } from "vue";
import type { SearchField } from "@/components/ReSearchBar/types";

export function useLoveRecords(_tableRef?: Ref) {
  const formRef = ref();

  const form = reactive({
    date: "",
    current: 1,
    size: 10
  });

  const dataList = ref([]);
  const loading = ref(true);

  // 详情相关
  const detailVisible = ref(false);
  const currentDetailId = ref<string | number>("");

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: 10,
    currentPage: 1,
    background: true
  });

  const columns: TableColumnList = [
    { label: "ID", prop: "id", minWidth: 80 },
    {
      label: "日期",
      prop: "recordDate",
      minWidth: 120,
      formatter: ({ recordDate }) => recordDate || "-"
    },
    { label: "内容", prop: "text", minWidth: 300 },
    { label: "心情", prop: "mood", minWidth: 100 },
    {
      label: "地点",
      prop: "location",
      minWidth: 150,
      formatter: ({ location }) => location?.name || "-"
    },
    {
      label: "媒体数",
      prop: "media",
      minWidth: 90,
      formatter: ({ media }) => (Array.isArray(media) ? media.length : 0)
    },
    {
      label: "创建时间",
      prop: "createdAt",
      minWidth: 160,
      formatter: ({ createdAt }) =>
        createdAt ? dayjs(createdAt).format("YYYY-MM-DD HH:mm:ss") : "-"
    },
    { label: "操作", fixed: "right", width: 220, slot: "operation" }
  ];

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  async function onSearch() {
    const searchId = ++latestSearchId;
    loading.value = true;
    try {
      const { data } = await getLoveRecordPage(toRaw(form));
      if (searchId !== latestSearchId) return;
      dataList.value = data.records ?? [];
      pagination.total = data.total ?? 0;
      pagination.pageSize = data.size ?? form.size;
      pagination.currentPage = data.current ?? form.current;
    } catch {
      if (searchId !== latestSearchId) return;
      dataList.value = [];
      pagination.total = 0;
    } finally {
      if (searchId === latestSearchId) loading.value = false;
    }
  }

  function resetForm(formEl: any) {
    if (!formEl) return;
    formEl.resetFields();
    form.current = 1;
    onSearch();
  }

  // 搜索区字段配置：仅日期一项，无需折叠
  const searchFields = computed<SearchField[]>(() => [
    { prop: "date", label: "日期", type: "date" }
  ]);

  function handleDelete(row: any) {
    deleteLoveRecord(row.id)
      .then(r => {
        if (r.code === 200) {
          message(`已删除ID为${row.id}的记录`, { type: "success" });
        }
      })
      .finally(() => {
        onSearch();
      });
  }

  function handleDetail(row: any) {
    currentDetailId.value = row.id;
    detailVisible.value = true;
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

  function openDialog(title = "新增", row?: any) {
    addDialog({
      title: `${title}记录`,
      props: {
        formInline: {
          id: row?.id ?? "",
          recordDate: row?.recordDate ?? "",
          text: row?.text ?? "",
          mood: row?.mood ?? "",
          location: row?.location ?? {
            name: "",
            latitude: 0,
            longitude: 0
          },
          media: row?.media ?? []
        }
      },
      width: RA_DIALOG_WIDTH.lg,
      draggable: true,
      fullscreen: deviceDetection(),
      fullscreenIcon: true,
      closeOnClickModal: false,
      contentRenderer: () => h(editForm, { ref: formRef, formInline: null }),
      beforeSure: (done, { options }) => {
        const FormRef = formRef.value.getRef();
        const curData = options.props.formInline as FormItemProps;
        FormRef.validate((valid: boolean) => {
          if (valid) {
            const api =
              title === "新增"
                ? addLoveRecord
                : () => updateLoveRecord(curData.id, curData);
            api(curData)
              .then(r => {
                message(r.msg, {
                  type: r.code === 200 ? "success" : "error"
                });
              })
              .finally(() => {
                done();
                onSearch();
              });
          }
        });
      }
    });
  }

  onMounted(() => {
    onSearch();
  });

  return {
    form,
    loading,
    columns,
    dataList,
    pagination,
    detailVisible,
    currentDetailId,
    searchFields,
    onSearch,
    resetForm,
    openDialog,
    handleDelete,
    handleDetail,
    handleSizeChange,
    handleCurrentChange
  };
}
