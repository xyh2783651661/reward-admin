import type { SysMenuVo } from "@/api/rbac";

export function parentOptions(nodes: SysMenuVo[], id?: number): SysMenuVo[] {
  return nodes
    .filter(node => node.menuType !== 2 && String(node.id) !== String(id))
    .map(node => ({
      ...node,
      children: parentOptions(node.children ?? [], id)
    }));
}
