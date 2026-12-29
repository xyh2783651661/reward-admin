import type { SystemConfigItem } from "./types";

type Payload = Omit<SystemConfigItem, "configValue"> & { configValue?: string };

export function configChanges(
  before: SystemConfigItem | undefined,
  after: Payload
) {
  const changes: string[] = [];
  function change(
    label: string,
    oldValue: string | undefined,
    newValue: string
  ) {
    if (oldValue === newValue) return;
    if (!before && !newValue) return;
    changes.push(
      label +
        "  " +
        (before ? (oldValue || "空") + " → " : "") +
        (newValue || "空")
    );
  }

  if (
    before?.sensitive &&
    after.configValue === undefined &&
    (before.configKey !== after.configKey ||
      before.valueType !== after.valueType ||
      !after.sensitive)
  ) {
    throw new Error("修改敏感配置的键、类型或取消敏感标识时，请填写新值");
  }
  change("配置键", before?.configKey, after.configKey);
  change("分组", before?.configGroup, after.configGroup);
  change("值类型", before?.valueType, after.valueType);
  change("说明", before?.description, after.description);
  if (before?.status !== after.status)
    change(
      "状态",
      before?.status ? "启用" : "禁用",
      after.status ? "启用" : "禁用"
    );
  if (before?.sensitive !== after.sensitive)
    change(
      "敏感标识",
      before?.sensitive ? "敏感" : "普通",
      after.sensitive ? "敏感" : "普通"
    );
  if (
    after.configValue !== undefined &&
    before?.configValue !== after.configValue
  ) {
    if (before?.sensitive || after.sensitive)
      changes.push(
        "配置值  " + (after.sensitive ? "写入新值（已隐藏）" : "新值将可见")
      );
    else change("配置值", before?.configValue, after.configValue);
  }
  return changes;
}
