import type { MenuLayoutChange, SysMenuVo } from "@/api/rbac";

export function reviewLayout(tree: SysMenuVo[]) {
  const nodes = new Map<string, SysMenuVo>();
  const changes: MenuLayoutChange[] = [];
  function collect(items: SysMenuVo[]) {
    for (const node of items) {
      nodes.set(String(node.id), node);
      if (node.layoutChange) changes.push(node.layoutChange);
      collect(node.children ?? []);
    }
  }
  collect(tree);
  function describe(change: MenuLayoutChange, side: "before" | "after") {
    const value = change[side];
    const parent = nodes.get(String(value.parentId));
    const group = parent?.layoutChange?.[side].menuName ?? parent?.menuName;
    return [group, value.menuName].filter(Boolean).join(" / ");
  }
  const rows = changes.map(change => ({
    change,
    moved: String(change.before.parentId) !== String(change.after.parentId),
    before: describe(change, "before"),
    after: describe(change, "after")
  }));
  rows.sort((a, b) => Number(b.moved) - Number(a.moved));
  return { rows, moved: rows.filter(item => item.moved).length };
}

export function parentOptions(nodes: SysMenuVo[], id?: number): SysMenuVo[] {
  return nodes
    .filter(node => node.menuType !== 2 && String(node.id) !== String(id))
    .map(node => ({
      ...node,
      children: parentOptions(node.children ?? [], id)
    }));
}
