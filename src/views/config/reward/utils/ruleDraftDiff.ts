/**
 * 规则草稿的纯比较逻辑（无 Vue 依赖，可被 Node harness 直接验证）。
 *
 * <p><b>为什么必须相对「生效版本」计算差异</b>：服务端把变更集叠加到当前草稿上，
 * 若前端拿「上次保存的草稿」当基线，只提交第二次改动，早先已保存的行不会出现在
 * 变更集里 —— 重开页面或二次编辑就会把前一次改动覆盖掉。
 * 统一以生效版为基线，每次提交的都是完整候选，服务端无论叠加在草稿还是生效版上结果一致。</p>
 */

export interface RuleParamValue {
  name: string;
  label: string;
  type: "int" | "double";
  min: number;
  max: number;
  hint: string;
  value: number | string | null;
}

/** 编辑态的一行规则。 */
export interface EditableRule {
  rewardKey: string;
  rewardType: string;
  rewardValue: number;
  description: string;
  status: number;
  params: RuleParamValue[];
  plainCondition: string | null;
  isJsonCondition: boolean;
  extraFields: Record<string, any>;
}

/** 服务端返回的规则行（草稿或生效版本）。 */
export interface RuleItemLike {
  rewardKey: string;
  rewardType: string;
  rewardValue: number;
  description: string;
  condition: string | null;
  status: number;
  params: RuleParamValue[];
}

export interface RuleChangeLike {
  rewardKey: string;
  removed?: boolean;
  rewardType?: string;
  rewardValue?: number;
  description?: string;
  condition?: string;
  status?: number;
}

export function parseCondition(raw: string | null | undefined) {
  const text = (raw ?? "").trim();
  if (!text.startsWith("{")) {
    return {
      isJson: false,
      plain: text || null,
      fields: {} as Record<string, any>
    };
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return {
        isJson: true,
        plain: null,
        fields: parsed as Record<string, any>
      };
    }
  } catch {
    // 坏 JSON 当纯文本处理
  }
  return {
    isJson: false,
    plain: text || null,
    fields: {} as Record<string, any>
  };
}

/** 把数字字符串归一成数字，避免 {"a":"10"} 与 {"a":10} 被判成不同。 */
function normalizeScalar(value: any): any {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
      return Number(trimmed);
    }
    return trimmed;
  }
  if (Array.isArray(value)) {
    return value.map(normalizeScalar);
  }
  if (value && typeof value === "object") {
    const sorted: Record<string, any> = {};
    Object.keys(value)
      .sort()
      .forEach(key => {
        sorted[key] = normalizeScalar(value[key]);
      });
    return sorted;
  }
  return value;
}

/**
 * 条件规范化：JSON 按键排序 + 数值字符串归一。
 *
 * <p>不做归一会出现「打开草稿就显示有未保存改动」：例如库里存的是
 * {@code {"fallbackTopN":"10"}}，输入框回写后变成 {@code {"fallbackTopN":10}}，
 * 两者语义相同却字面不同，保存/试算流程会被误判成一直在改。</p>
 */
export function canonicalCondition(raw: string | null | undefined): string {
  const text = (raw ?? "").trim();
  if (!text) return "";
  if (!text.startsWith("{")) return text;
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return JSON.stringify(normalizeScalar(parsed));
    }
  } catch {
    // 原文比较
  }
  return text;
}

export function toEditable(rule: RuleItemLike): EditableRule {
  const { isJson, plain, fields } = parseCondition(rule.condition);
  const paramNames = new Set((rule.params ?? []).map(item => item.name));
  const extraFields: Record<string, any> = {};
  Object.keys(fields).forEach(key => {
    if (!paramNames.has(key)) extraFields[key] = fields[key];
  });
  return {
    rewardKey: rule.rewardKey,
    rewardType: rule.rewardType,
    rewardValue: Number(rule.rewardValue ?? 0),
    description: rule.description ?? "",
    status: rule.status ?? 1,
    params: (rule.params ?? []).map(param => ({
      ...param,
      value: fields[param.name] ?? null
    })),
    plainCondition: plain,
    isJsonCondition: isJson,
    extraFields
  };
}

/** 生成保存用条件：只写有值的参数，未填的留给规则默认值。 */
export function buildCondition(rule: EditableRule): string {
  if (!rule.isJsonCondition) {
    return rule.plainCondition ?? "";
  }
  const result: Record<string, any> = { ...rule.extraFields };
  (rule.params ?? []).forEach(param => {
    const value = param.value;
    if (value === null || value === undefined || value === "") {
      return;
    }
    result[param.name] =
      param.type === "int" ? Math.round(Number(value)) : Number(value);
  });
  return Object.keys(result).length ? JSON.stringify(result) : "";
}

export function signatureOfEditable(rule: EditableRule): string {
  return JSON.stringify({
    value: rule.rewardValue,
    status: rule.status,
    description: (rule.description ?? "").trim(),
    condition: canonicalCondition(buildCondition(rule))
  });
}

export function signatureOfItem(rule: RuleItemLike): string {
  return JSON.stringify({
    value: Number(rule.rewardValue ?? 0),
    status: rule.status ?? 1,
    description: (rule.description ?? "").trim(),
    condition: canonicalCondition(rule.condition)
  });
}

/** 生效版签名表：所有「是否改动」都相对它判断。 */
export function effectiveSignatureMap(
  effectiveRules: RuleItemLike[] | null | undefined
) {
  const map: Record<string, string> = {};
  (effectiveRules ?? []).forEach(item => {
    map[item.rewardKey] = signatureOfItem(item);
  });
  return map;
}

/**
 * 相对生效版本收集变更集（绝对赋值，因此叠加到草稿或生效版都得到同一候选）。
 */
export function diffAgainstEffective(
  rules: EditableRule[],
  effectiveSignatures: Record<string, string>
): RuleChangeLike[] {
  return collectSubmissionChanges(
    rules,
    effectiveSignatures,
    effectiveSignatures
  );
}

/**
 * 提交用的变更集：**相对生效版 或 相对已保存草稿** 有差异的行都要带上。
 *
 * <p>为什么不能只带「相对生效版」的差异：服务端把变更叠加在当前草稿上。
 * 若用户先把 A 从 50 改成 60 保存，再把它改回 50，此时 A 与生效版相同、
 * 不会出现在「相对生效版」的差异里；不显式提交 A=50，草稿里的 60 就会被保留，
 * 得到 [60,70] 而不是用户预期的 [50,70]。因此恢复成生效值的行也必须显式传。</p>
 */
export function collectSubmissionChanges(
  rules: EditableRule[],
  effectiveSignatures: Record<string, string>,
  savedDraftSignatures: Record<string, string>
): RuleChangeLike[] {
  const changes: RuleChangeLike[] = [];
  const missing = new Set([
    ...Object.keys(effectiveSignatures),
    ...Object.keys(savedDraftSignatures)
  ]);
  rules.forEach(rule => {
    missing.delete(rule.rewardKey);
    const signature = signatureOfEditable(rule);
    const differsFromEffective =
      signature !== effectiveSignatures[rule.rewardKey];
    const saved = savedDraftSignatures[rule.rewardKey];
    const differsFromSaved = saved === undefined || signature !== saved;
    if (!differsFromEffective && !differsFromSaved) return;
    changes.push({
      rewardKey: rule.rewardKey,
      rewardType: rule.rewardType,
      rewardValue: rule.rewardValue,
      description: rule.description,
      status: rule.status,
      condition: buildCondition(rule)
    });
  });
  missing.forEach(rewardKey => changes.push({ rewardKey, removed: true }));
  return changes;
}

/** 试算从生效版本重建候选。保留草稿的原始条件字符串，确保与服务端摘要一致。 */
export function savedChangesForSimulation(
  saved: RuleItemLike[],
  effective: RuleItemLike[]
): RuleChangeLike[] {
  const previous = new Map(effective.map(row => [row.rewardKey, row]));
  const changes: RuleChangeLike[] = [];
  for (const row of saved) {
    const { rewardKey, rewardType, rewardValue, status } = row;
    const condition = row.condition ?? "";
    const description = row.description ?? "";
    const base = previous.get(rewardKey);
    previous.delete(rewardKey);
    if (
      base &&
      base.rewardType === rewardType &&
      base.rewardValue === rewardValue &&
      base.status === status &&
      (base.description ?? "") === description &&
      (base.condition ?? "") === condition
    ) {
      continue;
    }
    changes.push({
      rewardKey,
      rewardType,
      rewardValue,
      status,
      description,
      condition
    });
  }
  previous.forEach((_, rewardKey) =>
    changes.push({ rewardKey, removed: true })
  );
  return changes;
}

/** 与生效版不同的规则键集合（列表打「待发布」标记用）。 */
export function pendingKeys(
  rules: EditableRule[],
  effectiveSignatures: Record<string, string>
): Set<string> {
  return new Set(
    diffAgainstEffective(rules, effectiveSignatures).map(
      change => change.rewardKey
    )
  );
}

/**
 * 是否存在「未保存的编辑」：相对**已保存草稿**比较。
 *
 * <p>与 {@link diffAgainstEffective}（相对生效版）是两个不同的问题：
 * 草稿本来就该与生效版不同，才叫「待发布」；只有相对上次保存的草稿还有差异，
 * 才需要先保存。混用会把「保存后仍与生效版不同」误判成未保存，
 * 从而让发布按钮永久不可用。</p>
 */
export function hasUnsavedEdits(
  rules: EditableRule[],
  savedDraftSignatures: Record<string, string>
): boolean {
  if (rules.length !== Object.keys(savedDraftSignatures).length) return true;
  return rules.some(rule => {
    const saved = savedDraftSignatures[rule.rewardKey];
    return saved === undefined || signatureOfEditable(rule) !== saved;
  });
}
