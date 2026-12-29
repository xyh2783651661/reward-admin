import { onMounted, watch } from "vue";
import { useRoute } from "vue-router";

// 识别工作台传入的记录编号，切换菜单后忽略迟到的详情响应。
export function useRecordLink(
  key: string,
  open: (id: string, current: () => boolean) => void
) {
  const route = useRoute();
  const page = route.name;
  onMounted(() => {
    watch(
      () => (route.name === page ? route.query[key] : undefined),
      (value, _, cleanup) => {
        if (
          typeof value !== "string" ||
          !/^[1-9]\d{0,18}$/.test(value) ||
          (value.length === 19 && value > "9223372036854775807")
        )
          return;
        let active = true;
        cleanup(() => {
          active = false;
        });
        open(
          value,
          () => active && route.name === page && route.query[key] === value
        );
      },
      { immediate: true }
    );
  });
}
