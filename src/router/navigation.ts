/**
 * 前端信息架构（IA）注册表。
 *
 * 后端按模块下发菜单（权限、路由、图标仍以后端为准），前端在此把「叶子菜单」
 * 按业务职责重新归组，只作用于侧边导航 / 面包屑 / 页内相关页签，不改变真实路由。
 *
 * 新增页面的接入方式：
 * 1. 后端 / SQL 照常下发菜单；
 * 2. 在 NAV_GROUPS 对应分组的 patterns 中补一条路径正则（未登记的叶子会保留在后端原分组，不会丢失）；
 * 3. 若与其他页面属于同一业务流程，在 NAV_FAMILIES 中登记，即可自动出现页内相关页签。
 *
 * 详见 docs/NAVIGATION.md。
 */

export interface NavGroupDef {
  key: string;
  title: string;
  icon: string;
  /** 按顺序匹配叶子菜单路径，顺序即分组内的展示顺序；同一 pattern 内保持后端原顺序 */
  patterns: RegExp[];
}

export interface NavFamilyDef {
  key: string;
  title: string;
  patterns: RegExp[];
}

/** 去掉末尾 `/index`、`/` 与查询串，统一小写，便于正则匹配 */
export function normalizeNavPath(path = ""): string {
  return (
    path
      .split("?")[0]
      .replace(/\/index$/i, "")
      .replace(/\/+$/, "")
      .toLowerCase() || "/"
  );
}

/** 路径或某个前缀段，如 seg("monitor/cache") 同时命中 /monitor/cache 与 /monitor/cache/xxx，但不命中 /monitor/cache-monitor */
const seg = (prefix: string) => new RegExp(`^/${prefix}(/|$)`);

export const NAV_GROUPS: NavGroupDef[] = [
  {
    key: "analytics",
    title: "数据分析",
    icon: "ri:bar-chart-2-line",
    patterns: [/^\/analytics\//]
  },
  {
    key: "content",
    title: "内容运营",
    icon: "ri:article-line",
    patterns: [
      /^\/(publish|content)\/(?!(publish-)?(record|platform))/,
      /^\/(publish|content)\/(publish-)?record/,
      /^\/(publish|content)\/(publish-)?platform/,
      seg("daily-image"),
      seg("config/morning-greeting"),
      seg("notice")
    ]
  },
  {
    key: "business",
    title: "用户与业务",
    icon: "ri:user-heart-line",
    patterns: [
      seg("config/user"),
      seg("config/wechat-identity"),
      seg("config/reward"),
      seg("config/pocket-money"),
      seg("config/subject"),
      seg("config/exam-migration"),
      seg("love")
    ]
  },
  {
    key: "ai",
    title: "AI 与供应商",
    icon: "ri:robot-2-line",
    patterns: [
      seg("ai"),
      seg("monitor/ai-provider-model"),
      seg("monitor/ai-provider-health"),
      seg("monitor/geo-provider-health"),
      seg("monitor/image-provider-health"),
      /^\/monitor\/ai-call/
    ]
  },
  {
    key: "operations",
    title: "任务与运维",
    icon: "ri:server-line",
    patterns: [
      seg("config/mail-task"),
      seg("config/mail"),
      seg("config/holiday"),
      /^\/monitor\/task/,
      /^\/monitor\/content-fetch/,
      seg("monitor/cache-monitor"),
      seg("monitor/cache")
    ]
  },
  {
    key: "system",
    title: "系统与审计",
    icon: "ri:settings-3-line",
    patterns: [
      seg("permission"),
      seg("config/system-config"),
      /^\/(monitor\/)?logs?\//
    ]
  }
];

/** 同一业务流程的页面族：命中任一成员的页面顶部显示相关页签 */
export const NAV_FAMILIES: NavFamilyDef[] = [
  {
    key: "publish",
    title: "内容发布",
    patterns: [
      /^\/(publish|content)\/(?!(publish-)?(record|platform))/,
      /^\/(publish|content)\/(publish-)?record/,
      /^\/(publish|content)\/(publish-)?platform/
    ]
  },
  {
    key: "ai-config",
    title: "AI 配置",
    patterns: [
      seg("ai/prompt"),
      seg("ai/model-price"),
      seg("monitor/ai-provider-model")
    ]
  },
  {
    key: "provider-health",
    title: "供应商健康与调用",
    patterns: [
      seg("monitor/ai-provider-health"),
      seg("monitor/geo-provider-health"),
      seg("monitor/image-provider-health"),
      /^\/monitor\/ai-call/
    ]
  },
  {
    key: "love",
    title: "情侣空间",
    patterns: [seg("love")]
  },
  {
    key: "permission",
    title: "权限管理",
    patterns: [seg("permission")]
  },
  {
    key: "logs",
    title: "日志审计",
    patterns: [/^\/(monitor\/)?logs?\//]
  },
  {
    key: "mail",
    title: "邮件",
    patterns: [seg("config/mail-task"), seg("config/mail")]
  },
  {
    key: "cache",
    title: "缓存",
    patterns: [seg("monitor/cache-monitor"), seg("monitor/cache")]
  }
];

function matchIndex(patterns: RegExp[], normalized: string): number {
  return patterns.findIndex(pattern => pattern.test(normalized));
}

/** 叶子路径所属的 IA 分组 */
export function findNavGroup(path: string): NavGroupDef | undefined {
  const normalized = normalizeNavPath(path);
  return NAV_GROUPS.find(group => matchIndex(group.patterns, normalized) >= 0);
}

/** 叶子路径所属的页面族 */
export function findNavFamily(path: string): NavFamilyDef | undefined {
  const normalized = normalizeNavPath(path);
  return NAV_FAMILIES.find(
    family => matchIndex(family.patterns, normalized) >= 0
  );
}

/** 页面族成员在族内的排序下标（用于页签顺序） */
export function navFamilyOrder(family: NavFamilyDef, path: string): number {
  return matchIndex(family.patterns, normalizeNavPath(path));
}

type MenuNode = {
  path: string;
  name?: string;
  redirect?: string;
  meta?: Record<string, any>;
  children?: MenuNode[];
};

const isLeaf = (node: MenuNode) => !node.children || !node.children.length;

function collectLeaves(nodes: MenuNode[], out: MenuNode[] = []): MenuNode[] {
  nodes.forEach(node => {
    if (isLeaf(node)) out.push(node);
    else collectLeaves(node.children, out);
  });
  return out;
}

function removeLeaves(nodes: MenuNode[], moved: Set<MenuNode>): MenuNode[] {
  return nodes
    .map(node => {
      if (isLeaf(node)) return node;
      return { ...node, children: removeLeaves(node.children, moved) };
    })
    .filter(node => !moved.has(node) && (isLeaf(node) || node.children.length));
}

/**
 * 把后端下发的菜单树按 NAV_GROUPS 重新归组。
 * - 只移动叶子，叶子对象与路径不变，因此路由、权限、标签页均不受影响；
 * - 未登记的叶子保留在后端原分组；原分组被取空时自动消失；
 * - 顶层单页（如工作台）保持在最前。
 */
export function regroupMenus<T extends MenuNode>(menus: T[]): T[] {
  const leaves = collectLeaves(menus).filter(
    leaf => leaf.meta?.showLink !== false
  );

  const buckets = new Map<string, { leaf: MenuNode; order: number }[]>();
  const moved = new Set<MenuNode>();

  leaves.forEach(leaf => {
    const normalized = normalizeNavPath(leaf.path);
    for (const group of NAV_GROUPS) {
      const order = matchIndex(group.patterns, normalized);
      if (order < 0) continue;
      if (!buckets.has(group.key)) buckets.set(group.key, []);
      buckets.get(group.key).push({ leaf, order });
      moved.add(leaf);
      break;
    }
  });

  if (!moved.size) return menus;

  const topLevelLeaves = menus.filter(
    node => isLeaf(node) && !moved.has(node)
  );
  const remainingGroups = removeLeaves(
    menus.filter(node => !isLeaf(node)),
    moved
  ) as T[];

  const navGroups = NAV_GROUPS.filter(group => buckets.has(group.key)).map(
    (group, index) => {
      const children = buckets
        .get(group.key)
        // Array.prototype.sort 稳定：同一 pattern 内保持后端顺序
        .sort((a, b) => a.order - b.order)
        .map(item => item.leaf);
      return {
        path: `/nav-group/${group.key}`,
        name: `NavGroup_${group.key}`,
        redirect: children[0].path,
        meta: {
          title: group.title,
          icon: group.icon,
          rank: index + 10,
          showLink: true,
          navGroup: group.key
        },
        children
      } as unknown as T;
    }
  );

  return [...topLevelLeaves, ...navGroups, ...remainingGroups];
}

/** 页面所属分组（用于面包屑），沿用 regroupMenus 的归属规则 */
export function navGroupTitleOf(path: string): string | undefined {
  return findNavGroup(path)?.title;
}
