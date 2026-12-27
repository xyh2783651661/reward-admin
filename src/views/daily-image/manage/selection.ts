/** 反选只触及当前页，其他页选中的图片继续保留。 */
export function invertPage(selected: number[], page: number[]) {
  const before = new Set(selected),
    next = new Set(selected);
  for (const id of page) {
    if (before.has(id)) next.delete(id);
    else next.add(id);
  }
  return [...next];
}
