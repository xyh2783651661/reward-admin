/** 只记录搜索栏声明的简单字段，分页位置、结果对象和隐藏上下文均不保存。 */
export function valuesFor(fields: string[], model: Record<string, unknown>) {
  const record: Record<string, unknown> = {};
  for (const key of fields) {
    if (
      /password|token|secret|credential|__proto__|constructor|prototype/i.test(
        key
      )
    )
      continue;
    const input = model[key];
    if (input == null) record[key] = null;
    else if (["string", "boolean", "number"].includes(typeof input))
      record[key] = input;
    else if (
      Array.isArray(input) &&
      input.every(v => typeof v === "string" || typeof v === "number")
    )
      record[key] = input.slice();
  }
  return record;
}
export function preferenceId(
  scope: string,
  user: string,
  path: string,
  fields: string[]
) {
  return "ra:v1:" + JSON.stringify([scope, user, path, fields]);
}
export function validWidth(input: unknown) {
  return typeof input === "number" &&
    Number.isFinite(input) &&
    input >= 48 &&
    input <= 1600
    ? Math.round(input)
    : undefined;
}
export function pageSizeFrom(value: unknown, fallback: number) {
  const n = Number(value);
  return [10, 20, 30, 40, 50, 60, 80, 90, 100, 120].includes(n) ? n : fallback;
}

/** 顺序来自旧版本或本地存储时，每一列只允许取用一次，新增列保持默认可见性。 */
export function orderColumns<T extends { label?: unknown }>(
  columns: T[],
  order: string[] = []
): T[] {
  const remaining = columns.slice();
  const restored: T[] = [];
  for (const name of order) {
    const i = remaining.findIndex(column => String(column.label) === name);
    if (i >= 0) restored.push(...remaining.splice(i, 1));
  }
  return restored.concat(remaining);
}
