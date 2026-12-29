import { computed, shallowRef, type ComponentPublicInstance } from "vue";
import { useElementBounding, useWindowSize } from "@vueuse/core";

/** 使用组件生命周期内的尺寸监听，避免切换路由后延时访问已销毁的表格。 */
export function useTableViewport(offsetBottom = 108) {
  const tableRef = shallowRef<ComponentPublicInstance>();
  const { top } = useElementBounding(tableRef, { windowScroll: false });
  const { height, width } = useWindowSize();
  const tableHeight = computed(() =>
    Math.max(220, Math.floor(height.value - top.value - offsetBottom))
  );
  const pager = computed(() =>
    width.value < 640 ? { layout: "prev, pager, next", pagerCount: 5 } : {}
  );
  return { tableRef, tableHeight, pager };
}
