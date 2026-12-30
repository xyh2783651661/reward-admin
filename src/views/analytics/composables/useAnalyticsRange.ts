import { onActivated, ref } from "vue";
import { useRoute } from "vue-router";

// 分析页按 fullPath 缓存。仅在进入页面时读取专题链接，避免隐藏页面跟随别的页面发请求。
export function useAnalyticsRange(fallback = 30) {
  const { range } = useRoute().query;
  const days = fallback === 90 ? [1, 7, 30, 90, 180] : [1, 7, 30, 90];
  const requested = days.find(day => String(day) === range);
  const value = ref(requested ?? fallback);
  onActivated(() => {
    if (requested) value.value = requested;
  });
  return value;
}
