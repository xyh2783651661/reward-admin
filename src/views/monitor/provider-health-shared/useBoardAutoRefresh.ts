import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const STORAGE_PREFIX = "provider-health:auto-refresh:";

/**
 * 健康看板自动刷新：
 * - 每秒 tick 一次，驱动倒计时与「更新于 x 秒前」
 * - 页面不可见时暂停计时，回到前台且已到期时立即补刷一次
 * - 开关偏好按看板持久化（纯 UI 偏好，非业务数据）
 */
export function useBoardAutoRefresh(
  boardKey: string,
  refresh: () => unknown,
  intervalSeconds = 30
) {
  const storageKey = `${STORAGE_PREFIX}${boardKey}`;
  const enabled = ref(readPreference(storageKey));
  const countdown = ref(intervalSeconds);
  const now = ref(Date.now());
  let timer: ReturnType<typeof setInterval> | undefined;

  function trigger() {
    countdown.value = intervalSeconds;
    refresh();
  }

  function tick() {
    now.value = Date.now();
    if (!enabled.value || document.hidden) return;
    countdown.value -= 1;
    if (countdown.value <= 0) trigger();
  }

  function onVisibilityChange() {
    if (!document.hidden && enabled.value && countdown.value <= 0) trigger();
  }

  /** 手动刷新后重置倒计时，避免刚刷完又被自动刷新 */
  function resetCountdown() {
    countdown.value = intervalSeconds;
  }

  watch(enabled, value => {
    countdown.value = intervalSeconds;
    try {
      localStorage.setItem(storageKey, value ? "1" : "0");
    } catch {
      // 隐私模式等场景下存储不可用，忽略即可
    }
  });

  onMounted(() => {
    timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", onVisibilityChange);
  });

  onBeforeUnmount(() => {
    if (timer) clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });

  return { enabled, countdown, now, resetCountdown };
}

function readPreference(key: string) {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/** 「刚刚 / 12 秒前 / 3 分钟前」 */
export function formatUpdatedAgo(timestamp: number | null, now: number) {
  if (!timestamp) return "尚未加载";
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 5) return "刚刚更新";
  if (seconds < 60) return `${seconds} 秒前更新`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟前更新`;
  return `${Math.floor(minutes / 60)} 小时前更新`;
}
