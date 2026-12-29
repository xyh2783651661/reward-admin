import type { SysMenuVo } from "@/api/rbac";

export function menuChanges(
  tree: SysMenuVo[],
  original: number[],
  selected: number[]
) {
  const labels = new Map<number, string>();
  function visit(nodes: SysMenuVo[], parent: string) {
    for (const item of nodes) {
      const name = parent + (item.titleZh || item.menuName);
      labels.set(item.id, name + (item.perms ? " · " + item.perms : ""));
      visit(item.children ?? [], name + " / ");
    }
  }
  visit(tree, "");
  const before = new Set(original);
  const after = new Set(selected);
  const label = (id: number) => labels.get(id) ?? "菜单 #" + id;
  return {
    added: [...after].filter(id => !before.has(id)).map(label),
    removed: [...before].filter(id => !after.has(id)).map(label)
  };
}
