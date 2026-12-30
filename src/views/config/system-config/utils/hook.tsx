import { useListQuerySync } from "@/hooks/useListQuerySync";
import { hasPerms } from "@/utils/auth";
import { configChanges } from "./review";
import { confirmChanges } from "@/components/ReChangeHistory/confirm";
import { RA_DIALOG_WIDTH } from "@/constants";
import dayjs from "dayjs";
import editForm from "../form.vue";
import { message } from "@/utils/message";
import { getErrorMessage } from "@/utils/error";
import { ElMessageBox } from "element-plus";
import { usePublicHooks } from "@/hooks/usePublicHooks";
import { addDialog } from "@/components/ReDialog";
import type { PaginationProps } from "@pureadmin/table";
import { deviceDetection } from "@pureadmin/utils";
import {
  addSystemConfig,
  deleteSystemConfig,
  exportSystemConfigList,
  getSystemConfigDetail,
  getSystemConfigList,
  getSystemConfigOptions,
  updateSystemConfig
} from "@/api/system";
import { computed, h, reactive, ref, toRaw } from "vue";
import { useTableExport } from "../../composables";
import ReJsonField from "@/components/ReJsonField/index.vue";
import { normalizeBooleanValue } from "./rule";
import type { SearchField } from "@/components/ReSearchBar/types";
import type {
  ToggleValue,
  OptionItem,
  SystemConfigItem,
  SystemConfigPageReq,
  SystemConfigOptions,
  SystemConfigValueType
} from "./types";

const DEFAULT_FORM_INLINE: SystemConfigItem = {
  id: "",
  configKey: "",
  configValue: "",
  configGroup: "",
  valueType: "string",
  description: "",
  status: 1,
  sensitive: 0
};

const DEFAULT_FORM_OPTIONS: SystemConfigOptions = {
  valueTypes: [],
  statusOptions: [],
  sensitiveOptions: [],
  groups: []
};

function cloneDefaultFormInline() {
  return {
    ...DEFAULT_FORM_INLINE
  };
}

function normalizeFormInline(
  row?: Partial<SystemConfigItem> | null
): SystemConfigItem {
  const defaults = cloneDefaultFormInline();

  return {
    ...defaults,
    ...row,
    id: row?.id ?? defaults.id,
    configKey: String(row?.configKey ?? defaults.configKey),
    protectedValue: row?.sensitive === 1,
    configValue:
      row?.sensitive === 1
        ? ""
        : String(row?.configValue ?? defaults.configValue),
    configGroup: String(row?.configGroup ?? defaults.configGroup),
    valueType:
      (row?.valueType as SystemConfigValueType | "") || defaults.valueType,
    description: String(row?.description ?? defaults.description),
    status:
      typeof row?.status === "number"
        ? (row.status as ToggleValue)
        : defaults.status,
    sensitive:
      typeof row?.sensitive === "number"
        ? (row.sensitive as ToggleValue)
        : defaults.sensitive
  };
}

function normalizeFormOptions(
  options?: Partial<SystemConfigOptions> | null
): SystemConfigOptions {
  return {
    valueTypes: options?.valueTypes ?? [],
    statusOptions: options?.statusOptions ?? [],
    sensitiveOptions: options?.sensitiveOptions ?? [],
    groups: options?.groups ?? []
  };
}

function getOptionLabel<T>(
  options: Array<OptionItem<T>>,
  value: T | string | number | ""
) {
  return options.find(item => item.value === value)?.label ?? value ?? "-";
}

/**
 * 落库前按值类型规范化配置值。
 * <p>
 * 后端的 ValueType 校验只会拒绝格式错误，不会统一写法：
 * boolean 的 {@code 1 / on / yes} 都是合法值，落库前统一成 {@code true / false}，
 * 避免同一种语义在库里出现五六种写法，后续读配置的人还要自己猜。
 * <p>
 * JSON 仍然在这里做「解析 + 压缩」：语法错误会抛出，由调用方提示「表单校验失败」。
 */
function normalizeConfigValue(
  valueType: SystemConfigValueType | "",
  rawValue: string
) {
  const value = String(rawValue ?? "").trim();
  if (!value) return "";

  if (valueType === "boolean") {
    return normalizeBooleanValue(value) || value;
  }

  if (valueType === "json") {
    try {
      return JSON.stringify(JSON.parse(value));
    } catch {
      throw new Error("请检查配置值的 JSON 格式");
    }
  }

  return value;
}

function buildSubmitPayload(formInline: SystemConfigItem) {
  const payload = {
    id: formInline.id,
    configKey: formInline.configKey.trim(),
    revision: formInline.revision,
    configValue:
      formInline.protectedValue && !formInline.configValue.trim()
        ? undefined
        : normalizeConfigValue(formInline.valueType, formInline.configValue),
    configGroup: formInline.configGroup.trim(),
    valueType: formInline.valueType || "string",
    description: formInline.description ?? "",
    status: formInline.status,
    sensitive: formInline.sensitive
  };

  if (!payload.configKey) {
    throw new Error("配置 Key 为必填项");
  }

  if (payload.configValue === "" && payload.sensitive)
    throw new Error("请填写敏感配置值");
  return payload;
}

export function useSystemConfig() {
  const form = reactive<SystemConfigPageReq>({
    current: 1,
    size: 10,
    configKey: "",
    configValue: "",
    configGroup: "",
    valueType: "",
    status: "",
    sensitive: "",
    description: ""
  });
  const formRef = ref();
  const dataList = ref<SystemConfigItem[]>([]);
  const loading = ref(true);
  const optionsLoading = ref(false);
  const switchLoadMap = ref<Record<number, { loading?: boolean }>>({});
  const formOptions = ref<SystemConfigOptions>(DEFAULT_FORM_OPTIONS);
  const { switchStyle } = usePublicHooks();
  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: 10,
    currentPage: 1,
    background: true
  });
  const valueTypeLabelMap = computed(() => {
    return new Map(
      formOptions.value.valueTypes.map(item => [item.value, item.label])
    );
  });

  const columns: TableColumnList = [
    {
      label: "ID",
      prop: "id",
      width: 80,
      hide: true
    },
    {
      label: "配置 Key",
      prop: "configKey",
      minWidth: 260
    },
    {
      label: "配置说明",
      prop: "description",
      minWidth: 240,
      showOverflowTooltip: true,
      formatter: ({ description }) => description || "-"
    },
    {
      label: "配置值",
      prop: "configValue",
      minWidth: 260,
      cellRenderer: ({ row }) => {
        if (row.sensitive === 1) {
          return <span class="font-mono">已隐藏</span>;
        }
        if (row.valueType === "json") {
          return (
            <ReJsonField modelValue={row.configValue ?? ""} readonly compact />
          );
        }
        return <span class="font-mono">{row.configValue || "-"}</span>;
      }
    },
    {
      label: "配置分组",
      prop: "configGroup",
      minWidth: 140,
      formatter: ({ configGroup }) => configGroup || "-"
    },
    {
      label: "值类型",
      prop: "valueType",
      minWidth: 110,
      cellRenderer: ({ row }) => (
        <el-tag effect="plain">
          {valueTypeLabelMap.value.get(
            row.valueType as SystemConfigValueType
          ) ??
            row.valueType ??
            "-"}
        </el-tag>
      )
    },
    {
      label: "状态",
      prop: "status",
      minWidth: 96,
      cellRenderer: scope => (
        <el-switch
          size={scope.props.size === "small" ? "small" : "default"}
          disabled={!hasPerms("config:systemConfig:edit")}
          loading={switchLoadMap.value[scope.index]?.loading}
          v-model={scope.row.status}
          active-value={1}
          inactive-value={0}
          active-text="启用"
          inactive-text="禁用"
          inline-prompt
          style={switchStyle.value}
          onChange={() => onStatusChange(scope as any)}
        />
      )
    },
    {
      label: "敏感标识",
      prop: "sensitive",
      minWidth: 100,
      cellRenderer: ({ row }) => (
        <el-tag type={row.sensitive === 1 ? "danger" : "info"} effect="plain">
          {getOptionLabel(
            formOptions.value.sensitiveOptions,
            row.sensitive as ToggleValue
          )}
        </el-tag>
      )
    },
    {
      label: "更新时间",
      prop: "updatedTime",
      width: 168,
      formatter: ({ updatedTime }) =>
        updatedTime ? dayjs(updatedTime).format("YYYY-MM-DD HH:mm:ss") : "-"
    },
    {
      label: "创建时间",
      prop: "createdTime",
      width: 168,
      hide: true,
      formatter: ({ createdTime }) =>
        createdTime ? dayjs(createdTime).format("YYYY-MM-DD HH:mm:ss") : "-"
    },
    {
      label: "操作",
      fixed: "right",
      width: 196,
      slot: "operation"
    }
  ];

  async function loadOptions() {
    optionsLoading.value = true;

    try {
      const { data } = await getSystemConfigOptions<SystemConfigOptions>();
      formOptions.value = normalizeFormOptions(data);
    } catch (error) {
      message(getErrorMessage(error, "加载配置选项失败"), {
        type: "error"
      });
    } finally {
      optionsLoading.value = false;
    }
  }

  // 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
  let latestSearchId = 0;

  const queryState = useListQuerySync(form, {
    keys: [
      "configKey",
      "description",
      "configGroup",
      "status",
      "current",
      "size"
    ],
    onExternalChange: onSearch
  });
  async function onSearch() {
    queryState.syncToUrl();
    const searchId = ++latestSearchId;
    loading.value = true;

    try {
      const { data } = await getSystemConfigList<SystemConfigItem>(toRaw(form));
      if (searchId !== latestSearchId) return;
      dataList.value = data?.records ?? [];
      pagination.total = data?.total ?? 0;
      pagination.pageSize = data?.size ?? 10;
      pagination.currentPage = data?.current ?? 1;
    } catch (error) {
      if (searchId !== latestSearchId) return;
      dataList.value = [];
      pagination.total = 0;
      message(getErrorMessage(error, "加载系统配置失败"), {
        type: "error"
      });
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

  async function openDialog(title = "新增", row?: SystemConfigItem) {
    const isEdit = title !== "新增" && row?.id !== undefined && row?.id !== "";
    let currentRow = cloneDefaultFormInline();

    try {
      const tasks: Array<Promise<unknown>> = [loadOptions()];

      if (isEdit && row?.id !== undefined) {
        tasks.push(
          getSystemConfigDetail<SystemConfigItem>(row.id).then(
            result => result.data
          )
        );
      }

      const result = await Promise.all(tasks);
      if (isEdit && !(result[1] as SystemConfigItem)?.revision)
        throw new Error("缺少配置版本，请重新加载");
      currentRow = normalizeFormInline(
        isEdit ? (result[1] as SystemConfigItem) : row
      );
    } catch (error) {
      message(getErrorMessage(error, `${title}数据加载失败`), {
        type: "error"
      });
      return;
    }

    const before = isEdit ? { ...currentRow } : undefined;
    addDialog({
      title: `${title}配置`,
      props: {
        formInline: currentRow,
        formOptions: formOptions.value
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
          formInline: currentRow,
          formOptions: formOptions.value
        }),
      beforeSure: async (done, { options, closeLoading }) => {
        const FormRef = formRef.value?.getRef();
        const curData = options.props.formInline as SystemConfigItem;

        if (!FormRef) {
          closeLoading();
          return;
        }

        FormRef.validate(async valid => {
          if (!valid) {
            closeLoading();
            return;
          }

          let payload: ReturnType<typeof buildSubmitPayload>;

          try {
            payload = buildSubmitPayload(curData);
            const changes = configChanges(before, payload);
            if (!changes.length) throw new Error("没有需要保存的改动");
            if (
              !(await confirmChanges(
                `核对配置 · ${payload.configKey}`,
                changes,
                before?.sensitive === 1 && !payload.sensitive
                  ? "取消敏感标识并保存"
                  : "确认保存"
              ))
            ) {
              closeLoading();
              return;
            }
          } catch (error) {
            closeLoading();
            message(getErrorMessage(error, "表单校验失败"), {
              type: "warning"
            });
            return;
          }

          try {
            const result = isEdit
              ? await updateSystemConfig(payload)
              : await addSystemConfig(payload);

            if (result.code !== 200) {
              throw new Error(result.msg || `${title}失败`);
            }

            message(`${title}配置成功`, {
              type: "success"
            });
            done();
            await Promise.all([onSearch(), loadOptions()]);
          } catch (error) {
            closeLoading();
            message(getErrorMessage(error, `${title}失败`), {
              type: "error"
            });
          }
        });
      }
    });
  }

  async function onStatusChange({ row, index }) {
    const targetStatus = row.status as ToggleValue;
    const previousStatus = targetStatus === 1 ? 0 : 1;

    try {
      await ElMessageBox.confirm(
        `确认${targetStatus === 1 ? "启用" : "禁用"}配置「${row.configKey}」？`,
        "系统提示",
        {
          confirmButtonText: "确定",
          cancelButtonText: "取消",
          type: "warning",
          draggable: true
        }
      );
    } catch {
      row.status = previousStatus;
      return;
    }

    switchLoadMap.value[index] = Object.assign({}, switchLoadMap.value[index], {
      loading: true
    });

    try {
      const result = await updateSystemConfig({
        id: row.id,
        revision: row.revision,
        status: targetStatus
      });

      if (result.code !== 200) {
        throw new Error(result.msg || "状态更新失败");
      }

      message(`已${targetStatus === 1 ? "启用" : "禁用"}${row.configKey}`, {
        type: "success"
      });
      await onSearch();
    } catch (error) {
      row.status = previousStatus;
      message(getErrorMessage(error, "状态更新失败"), {
        type: "error"
      });
    } finally {
      switchLoadMap.value[index] = Object.assign(
        {},
        switchLoadMap.value[index],
        {
          loading: false
        }
      );
    }
  }

  function handleDelete(row: SystemConfigItem) {
    if (!row.revision)
      return message("缺少配置版本，请刷新页面", { type: "warning" });
    deleteSystemConfig(row.id as string | number, row.revision)
      .then(result => {
        if (result.code !== 200) {
          throw new Error(result.msg || "删除失败");
        }

        message(`已删除配置 ${row.configKey}`, {
          type: "success"
        });
        form.current = 1;
      })
      .catch(error => {
        message(getErrorMessage(error, "删除失败"), {
          type: "error"
        });
      })
      .finally(() => {
        void Promise.all([onSearch(), loadOptions()]);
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

  function handleSelectionChange(_val: SystemConfigItem[]) {}

  const { exportLoading, exportExcel } = useTableExport(
    exportSystemConfigList,
    "系统配置.xlsx",
    () => toRaw(form)
  );

  const searchFields = computed<SearchField[]>(() => [
    { prop: "configKey", label: "配置 Key", type: "input", width: "lg" },
    { prop: "configValue", label: "配置值", type: "input" },
    {
      prop: "status",
      label: "状态",
      type: "select",
      width: "sm",
      options: formOptions.value.statusOptions,
      optionsLoading: optionsLoading.value
    },
    { prop: "description", label: "说明", type: "input" },
    {
      prop: "configGroup",
      label: "配置分组",
      type: "select",
      filterable: true,
      allowCreate: true,
      options: formOptions.value.groups,
      optionsLoading: optionsLoading.value
    },
    {
      prop: "valueType",
      label: "值类型",
      type: "select",
      options: formOptions.value.valueTypes,
      optionsLoading: optionsLoading.value
    },
    {
      prop: "sensitive",
      label: "敏感标识",
      type: "select",
      options: formOptions.value.sensitiveOptions,
      optionsLoading: optionsLoading.value
    }
  ]);

  void Promise.all([onSearch(), loadOptions()]);

  return {
    form,
    formOptions,
    searchFields,
    loading,
    optionsLoading,
    columns,
    dataList,
    pagination,
    onSearch,
    resetForm,
    openDialog,
    handleDelete,
    handleSizeChange,
    handleCurrentChange,
    handleSelectionChange,
    exportLoading,
    exportExcel
  };
}
