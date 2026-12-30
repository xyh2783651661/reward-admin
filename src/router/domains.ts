/** 展示层只归并已授权目录。注册路由、授权树和原始菜单数据仍然使用服务端结构。 */
export interface MenuNode {
  path: string;
  meta?: {
    title?: string;
    showLink?: boolean;
    fixedTag?: boolean;
    icon?: unknown;
  };
  children?: MenuNode[];
}
const domains = [
  { roots: ["/config"], title: "学习与奖励", en: "Learning & rewards" },
  { roots: ["/daily-image"], title: "内容运营", en: "Content" },
  { roots: ["/ai/prompt"], title: "AI 服务", en: "AI services" },
  {
    roots: ["/task", "/message"],
    title: "自动化与通知",
    en: "Automation & notifications"
  },
  { roots: ["/analytics"], title: "数据洞察", en: "Insights" },
  {
    roots: ["/permission", "/monitor", "/log"],
    title: "系统管理",
    en: "Administration"
  }
];
export function domainMenus(nodes: MenuNode[], english = false): MenuNode[] {
  const visible = nodes.filter(n => n.meta?.showLink !== false);
  const grouped = new Set<MenuNode>();
  const index: MenuNode[] = [];
  for (const domain of domains) {
    const groups = domain.roots.flatMap(path =>
      visible.filter(n => n.path === path && n.children?.length)
    );
    if (!groups.length) continue;
    groups.forEach(n => grouped.add(n));
    const root = groups[0];
    index.push({
      ...root,
      meta: { ...root.meta, title: english ? domain.en : domain.title },
      children: groups.flatMap(node => node.children ?? [])
    });
  }
  return [
    ...visible.filter(n => n.path === "/"),
    ...index,
    ...visible.filter(n => n.path !== "/" && !grouped.has(n))
  ];
}

export function menuTrail(nodes: MenuNode[], path: string): MenuNode[] {
  for (const item of nodes) {
    if (item.meta?.showLink === false) continue;
    if (item.path === path) return [item];
    const child = menuTrail(item.children ?? [], path);
    if (child.length) return item.path === "/" ? child : [item, ...child];
  }
  return [];
}

export function limitTabs<T extends MenuNode>(items: T[], limit = 12) {
  if (!Array.isArray(items)) return [];
  if (!Number.isSafeInteger(limit) || limit < 2) limit = 12;
  const tabs = [...items];
  while (tabs.length > limit) {
    const index = tabs.findIndex(
      (v, i) =>
        i > 0 &&
        i < tabs.length - 1 &&
        !v.meta?.fixedTag &&
        v.path !== "/welcome"
    );
    if (index < 0) break;
    tabs.splice(index, 1);
  }
  return tabs;
}
