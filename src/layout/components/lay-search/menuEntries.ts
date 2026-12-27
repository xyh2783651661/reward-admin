import { ref } from "vue";
import { storageLocal } from "@pureadmin/utils";
import type { optionsItem } from "./types";

export const HISTORY_KEY = "menu-search-history";
export const COLLECT_KEY = "menu-search-collect";
const revision = ref(0);

export interface MenuItem {
  path: string;
  meta?: optionsItem["meta"] & { showLink?: boolean };
  children?: MenuItem[];
}

/** 只使用当前菜单中的页面，历史缓存的标题和权限可能已经过期。 */
export function menuPages(nodes: MenuItem[]) {
  const pages = new Map<string, optionsItem>();
  function visit(menu: MenuItem) {
    if (menu.meta?.showLink === false) return;
    if (menu.children?.length) {
      menu.children.forEach(visit);
    } else if (
      /^\/(?!\/)/.test(menu.path) &&
      !menu.path.includes(":") &&
      menu.meta?.title
    ) {
      pages.set(menu.path, {
        path: menu.path,
        meta: menu.meta,
        type: "collect"
      });
    }
  }
  nodes.forEach(visit);
  return pages;
}

export function readMenuList(key: string, pages: Map<string, optionsItem>) {
  // 同一页面写入 localStorage 不会触发 storage 事件。
  void revision.value;
  const stored = storageLocal().getItem<optionsItem[]>(key);
  const results: optionsItem[] = [];
  for (const item of Array.isArray(stored) ? stored : []) {
    const page = pages.get(item?.path);
    if (page && !results.some(x => x.path === page.path))
      results.push({
        ...page,
        type: key === COLLECT_KEY ? "collect" : "history"
      });
  }
  return results;
}

export function saveMenuList(key: string, items: optionsItem[]) {
  storageLocal().setItem(
    key,
    items.map(({ path, type, meta }) => ({
      path,
      type,
      meta: { title: meta?.title, icon: meta?.icon }
    }))
  );
  revision.value++;
}
