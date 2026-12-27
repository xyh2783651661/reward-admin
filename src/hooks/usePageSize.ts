import { useRoute } from "vue-router";
import { useUserStoreHook } from "@/store/modules/user";
import { preferenceId, pageSizeFrom } from "@/utils/listPreferences";

export function usePageSize(fallback = 10) {
  const user = useUserStoreHook().username;
  const key = preferenceId("page", user, useRoute().path, []);
  let initialSize = fallback;
  try {
    if (user) initialSize = pageSizeFrom(localStorage.getItem(key), fallback);
  } catch {
    /* 浏览器禁用了本地存储 */
  }
  function saveSize(n: number) {
    try {
      if (user) localStorage.setItem(key, String(pageSizeFrom(n, fallback)));
    } catch {
      /* 本次翻页仍然生效 */
    }
  }
  return { initialSize, saveSize };
}
