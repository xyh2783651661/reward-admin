import { watch } from "vue";
import { useRoute, useRouter, type LocationQuery } from "vue-router";

type FieldKind = "string" | "number" | "range";

export interface ListQuerySyncOptions<T> {
  /** 需要同步到 URL 的表单字段（含 current / size） */
  keys: Array<keyof T & string>;
  /** 读写前将外部链接的参数转换为列表字段，避免重置后仍残留旧参数 */
  normalizeQuery?: (query: LocationQuery) => LocationQuery;
  /** 默认值为 undefined 时无法推断类型，需显式声明为数字的字段 */
  numberKeys?: Array<keyof T & string>;
  /**
   * 页面被 keep-alive 复用时，从外部（下钻链接、浏览器前进后退）带入新的筛选，
   * 表单已按 URL 回填后调用，通常传入刷新列表的方法。
   */
  onExternalChange?: () => void;
}

const clone = <V>(value: V): V =>
  Array.isArray(value) ? ([...value] as V) : value;

const isEmptyValue = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

const serialize = (query: LocationQuery) =>
  JSON.stringify(
    Object.keys(query)
      .sort()
      .map(key => [key, query[key]])
  );

/**
 * 列表筛选条件与 URL query 双向同步。
 *
 * 刷新页面、复制链接分享、浏览器后退时都能还原同一份筛选与分页；
 * 与默认值相同的字段不写入 URL，保持地址简洁。
 */
export function useListQuerySync<T extends Record<string, any>>(
  form: T,
  options: ListQuerySyncOptions<T>
) {
  const route = useRoute();
  const router = useRouter();
  const pagePath = route.path;
  const {
    keys,
    numberKeys = [],
    normalizeQuery = query => query,
    onExternalChange
  } = options;

  const defaults = Object.fromEntries(
    keys.map(key => [key, clone(form[key])])
  ) as Pick<T, (typeof keys)[number]>;

  const kindOf = (key: keyof T & string): FieldKind => {
    const value = defaults[key];
    if (Array.isArray(value)) return "range";
    if (typeof value === "number" || numberKeys.includes(key)) return "number";
    return "string";
  };

  let lastSynced = "";

  function readValue(key: keyof T & string, raw: LocationQuery[string]) {
    const fallback = clone(defaults[key]);
    switch (kindOf(key)) {
      case "range": {
        const list = (Array.isArray(raw) ? raw : [raw]).filter(
          (item): item is string => typeof item === "string" && item !== ""
        );
        return list.length === 2 ? list : fallback;
      }
      case "number": {
        const num = Number(raw);
        return typeof raw === "string" && Number.isFinite(num) && num > 0
          ? num
          : fallback;
      }
      default:
        return typeof raw === "string" ? raw : fallback;
    }
  }

  /** 按当前 URL 整体覆盖表单：缺省的字段回到默认值，避免上一次的筛选残留 */
  function hydrate(raw: LocationQuery = route.query) {
    const query = normalizeQuery(raw);
    for (const key of keys) {
      (form as Record<string, unknown>)[key] = readValue(key, query[key]);
    }
  }

  /**
   * 恢复默认筛选。el-form 的 resetFields 会回到「挂载时」的值，
   * 而挂载前表单已按 URL 回填，单靠它会把 URL 带入的条件又填回去。
   */
  function resetToDefaults() {
    for (const key of keys) {
      (form as Record<string, unknown>)[key] = clone(defaults[key]);
    }
  }

  /** 是否存在偏离默认值的筛选条件（分页字段不算），用于区分「无数据」与「被筛选掉」 */
  function hasActiveFilters() {
    return keys.some(key => {
      if (key === "current" || key === "size") return false;
      const value = form[key];
      const fallback = defaults[key];
      if (isEmptyValue(value) && isEmptyValue(fallback)) return false;
      return JSON.stringify(value) !== JSON.stringify(fallback);
    });
  }

  function buildQuery(): LocationQuery {
    const query: LocationQuery = {};
    for (const [key, value] of Object.entries(normalizeQuery(route.query))) {
      if (!keys.includes(key as keyof T & string)) query[key] = value;
    }
    for (const key of keys) {
      const value = form[key];
      if (isEmptyValue(value)) continue;
      if (JSON.stringify(value) === JSON.stringify(defaults[key])) continue;
      query[key] = Array.isArray(value) ? value.map(String) : String(value);
    }
    return query;
  }

  /** 每次发起查询前调用，把当前筛选写回 URL（replace，不产生历史记录） */
  function syncToUrl() {
    if (route.path !== pagePath) return;
    const query = buildQuery();
    const next = serialize(query);
    lastSynced = next;
    if (next === serialize(route.query)) return;
    router.replace({ path: pagePath, query }).catch(() => {});
  }

  /** 判断某次 query 变化是否由 syncToUrl 自己触发 */
  function isSelfNavigation(query: LocationQuery = route.query) {
    return serialize(query) === lastSynced;
  }

  function hasManagedKey(raw: LocationQuery) {
    const query = normalizeQuery(raw);
    return keys.some(key => !isEmptyValue(query[key]));
  }

  hydrate();

  if (onExternalChange) {
    watch(
      () => route.query,
      query => {
        if (route.path !== pagePath || isSelfNavigation(query)) return;
        // 切回已缓存的标签页时地址往往不带 query：保留页面上的筛选并补写回 URL，
        // 而不是把用户的筛选清空
        if (!hasManagedKey(query)) {
          syncToUrl();
          return;
        }
        hydrate(query);
        onExternalChange();
      }
    );
  }

  return {
    hydrate,
    resetToDefaults,
    hasActiveFilters,
    syncToUrl,
    isSelfNavigation,
    hasManagedKey
  };
}
