import { ref, shallowRef, watch } from "vue";
import { useUserStoreHook } from "@/store/modules/user";
import { resultData } from "@/utils/error";
import type { ApiResult } from "@/api/types";

/** 分页只带摘要。切换记录、关闭抽屉或角色变化时丢弃此前的详情请求。 */
export function useDiagnosticDetail<T extends { id: number }>(
  load: (id: number) => Promise<ApiResult<T>>
) {
  const selected = shallowRef<T | null>(null);
  const drawerItem = shallowRef<T | null>(null);
  const drawerVisible = ref(false);
  const detailLoading = ref(false);
  const detailError = ref("");
  const user = useUserStoreHook();

  function openDetail(row: T) {
    selected.value = row;
    drawerVisible.value = true;
  }

  watch(
    [
      () => selected.value?.id,
      drawerVisible,
      () => user.roles.includes("admin")
    ],
    async ([id, visible, admin], _, onCleanup) => {
      const row = selected.value;
      drawerItem.value = visible ? row : null;
      detailError.value = "";
      detailLoading.value = false;
      if (id == null || !visible || !admin) return;
      let active = true;
      onCleanup(() => {
        active = false;
      });
      detailLoading.value = true;
      try {
        const detail = resultData(await load(id));
        if (String(detail.id) !== String(id)) throw new Error("记录不匹配");
        if (active) drawerItem.value = detail;
      } catch {
        if (active) detailError.value = "详情加载失败，当前仅显示列表摘要";
      } finally {
        if (active) detailLoading.value = false;
      }
    }
  );
  return { drawerVisible, drawerItem, detailLoading, detailError, openDetail };
}
