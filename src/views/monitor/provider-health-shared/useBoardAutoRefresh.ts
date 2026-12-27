import {
  onActivated,
  onDeactivated,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";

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

  let next = Date.now() + intervalSeconds * 1000;
  function resetCountdown() {
    countdown.value = intervalSeconds;
    next = Date.now() + intervalSeconds * 1000;
  }

  function tick() {
    if (document.hidden) return;
    now.value = Date.now();
    if (!enabled.value) return;
    countdown.value = Math.max(0, Math.ceil((next - now.value) / 1000));
    if (countdown.value === 0) {
      resetCountdown();
      refresh();
    }
  }

  watch(enabled, value => {
    resetCountdown();
    try {
      localStorage.setItem(storageKey, value ? "1" : "0");
    } catch {
      // 隐私模式等场景下存储不可用，忽略即可
    }
  });

  function start() {
    if (timer != null) return;
    timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    tick();
  }
  function stop() {
    if (timer != null) clearInterval(timer);
    timer = undefined;
    document.removeEventListener("visibilitychange", tick);
  }
  onMounted(start);
  onActivated(start);
  onDeactivated(stop);
  onBeforeUnmount(stop);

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
