import type { SysRoleVo } from "@/api/rbac";

// 未出现在可用角色列表里的旧绑定只能移除，不能重新授予。
export function roleLabel(id: number, roles: SysRoleVo[]) {
  const role = roles.find(item => item.id === id && item.status !== 0);
  return {
    label: role?.roleName ?? `角色 ${id}（停用或已移除）`,
    active: !!role
  };
}

export function sameRoles(before: number[], after: number[]) {
  const selected = new Set(after);
  return (
    before.length === selected.size && before.every(id => selected.has(id))
  );
}
