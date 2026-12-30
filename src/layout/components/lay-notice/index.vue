<script setup lang="ts">
import { useEventBus } from "@vueuse/core";
import AlertHandling from "@/views/notice/sysNotice/AlertHandling.vue";
import type { AlertProgress } from "@/views/notice/sysNotice/utils/types";
import NoticeBusiness from "@/views/notice/sysNotice/NoticeBusiness.vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { resultData } from "@/utils/error";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import {
  getNoticePanel,
  noticeReadState,
  getNotifyPage,
  visibleNotice,
  markAllNoticeRead,
  markNoticeRead
} from "@/api/notice";
import { message } from "@/utils/message";
import { getToken } from "@/utils/auth";
import { NoticeSocket } from "@/utils/noticeSocket";
import { groupNotices, type NoticeListItem, type NoticeTabItem } from "./data";
import NoticeList from "./components/NoticeList.vue";
import BellIcon from "~icons/ep/bell";
import RefreshIcon from "~icons/ep/refresh";
import BackIcon from "~icons/ep/arrow-left";
import DoneIcon from "~icons/ep/check";
import { navigateTo } from "@/utils/navigation";

const { t } = useI18n();
const router = useRouter();

const loading = ref(false);
const actionLoading = ref(false);
const notices = ref<NoticeTabItem[]>([]);
const activeKey = ref("notify");
const generatedAt = ref("");
const noticesNum = ref(0);
const drawerVisible = ref(false);
const detailItem = ref<NoticeListItem | null>(null);
const detailLoading = ref(false);
const detailData = ref<Record<string, any> | null>(null);
const detailFailed = ref(false);
const detailQueue = ref<NoticeListItem[]>([]);
const keyword = ref("");
const unreadOnly = ref(false);
const highPriorityOnly = ref(false);
const level = ref("");
const levels = [
  { value: "high", label: "警告及以上" },
  { value: "9", label: "紧急" },
  { value: "7", label: "警告" },
  { value: "5", label: "普通" },
  { value: "4", label: "信息" }
];
const scrollEl = ref<HTMLElement | null>(null);
const listError = ref("");
const moreFailed = ref(false);
const notifyLoadingMore = ref(false);
const changed = ref(false);
const socketConnected = ref(false);
const badgeFailed = ref(false);
const notifyBusy = ref(false);
const marking = new Set<string>();
let panelId = 0;
let pageId = 0;
let badgeId = 0;
let detailId = 0;
let page = 1;
let savedScroll = 0;
let needsReorder = false;
let searchTimer: ReturnType<typeof setTimeout>;
let pushTimer: ReturnType<typeof setTimeout>;
let boundaryTimer: ReturnType<typeof setTimeout>;
let stateSeq = 0;
let pollTimer: ReturnType<typeof setInterval>;
const activeTab = computed(() =>
  notices.value.find(tab => tab.key === activeKey.value)
);
const segmentOptions = computed(() =>
  notices.value.map(tab => ({
    value: tab.key,
    label:
      tab.key === "notify" && noticesNum.value
        ? `通知 ${noticesNum.value}`
        : tab.name
  }))
);
const hasFilter = computed(
  () =>
    !!(
      keyword.value.trim() ||
      unreadOnly.value ||
      highPriorityOnly.value ||
      level.value
    )
);
const filteredList = computed(() => {
  const tab = activeTab.value;
  if (!tab) return [];
  if (tab.key === "notify") return tab.list;
  const kw = keyword.value.trim().toLowerCase();
  return tab.list.filter(
    item =>
      (!highPriorityOnly.value || item.status === "danger") &&
      (!kw ||
        [item.title, item.description].some(text =>
          text?.toLowerCase().includes(kw)
        ))
  );
});
const resultCount = computed(() =>
  activeKey.value === "notify"
    ? (activeTab.value?.total ?? filteredList.value.length)
    : filteredList.value.length
);
const emptyText = computed(() =>
  hasFilter.value
    ? "没有符合条件的结果"
    : activeTab.value?.emptyText || t("status.pureNoMessage")
);
const detailIndex = computed(() =>
  detailQueue.value.findIndex(item => item.id === detailItem.value?.id)
);
const canPrevDetail = computed(() => detailIndex.value > 0);
const canNextDetail = computed(
  () =>
    detailIndex.value >= 0 && detailIndex.value < detailQueue.value.length - 1
);

const alertUpdates = useEventBus("notice-alert-changed");
function handleAlertChanged(
  id: string | number,
  progress?: AlertProgress | null
) {
  if (detailData.value?.id === id) detailData.value.alert = progress;
  alertUpdates.emit();
}

function getNoticeReadId(item: NoticeListItem) {
  return item.noticeId ?? String(item.id).match(/\d+$/)?.[0] ?? item.id;
}

function invalidatePage() {
  clearTimeout(searchTimer);
  pageId++;
  notifyBusy.value = false;
  notifyLoadingMore.value = false;
  moreFailed.value = false;
}

async function loadBadge() {
  const id = ++badgeId;
  const seq = ++stateSeq;
  try {
    const state = resultData(await noticeReadState());
    if (seq !== stateSeq) return;
    clearTimeout(boundaryTimer);
    // 使用服务端计算的相对时间，客户端时区或时钟偏移不影响到点刷新。
    if (
      state.refreshAfterMs != null &&
      Number.isFinite(Number(state.refreshAfterMs))
    ) {
      const delay = Math.max(500, Number(state.refreshAfterMs) + 300);
      boundaryTimer = setTimeout(
        () => syncBadge(true),
        Math.min(delay, 2147483000)
      );
    }
    const data = state.unread;
    if (id !== badgeId) return;
    const count = Number(data);
    if (data == null || !Number.isSafeInteger(count) || count < 0)
      throw new Error("缺少通知计数");
    if (drawerVisible.value && noticesNum.value !== count) changed.value = true;
    noticesNum.value = count;
    badgeFailed.value = false;
  } catch {
    if (id === badgeId) badgeFailed.value = true;
  }
}

function loadFirstPage(delay = 0) {
  invalidatePage();
  if (!drawerVisible.value || activeKey.value !== "notify" || loading.value)
    return;
  listError.value = "";
  notifyBusy.value = true;
  if (scrollEl.value) scrollEl.value.scrollTop = 0;
  if (delay) searchTimer = setTimeout(() => void loadPage(false), delay);
  else void loadPage(false);
}

async function loadPage(append: boolean) {
  const tab = activeTab.value;
  if (!tab || tab.key !== "notify" || loading.value || !drawerVisible.value)
    return;
  if (
    append &&
    (!tab.hasMore ||
      notifyLoadingMore.value ||
      notifyBusy.value ||
      listError.value)
  )
    return;
  const id = ++pageId;
  const next = append ? page + 1 : 1;
  const keep = append ? tab.list : [];
  notifyLoadingMore.value = append;
  notifyBusy.value = !append;
  moreFailed.value = false;
  try {
    const data = resultData(
      await getNotifyPage({
        page: next,
        size: 20,
        keyword: keyword.value.trim() || undefined,
        unreadOnly: unreadOnly.value || undefined,
        priorityOnly: level.value === "high" || undefined,
        priority:
          level.value && level.value !== "high"
            ? Number(level.value)
            : undefined
      })
    );
    if (id !== pageId) return;
    const items = Array.from(
      new Map([...keep, ...data.list].map(n => [n.id, n])).values()
    );
    page = next;
    Object.assign(tab, data, { list: items });
    badgeId++;
    noticesNum.value = data.unread;
    badgeFailed.value = false;
    listError.value = "";
    needsReorder = false;
  } catch {
    if (id !== pageId) return;
    if (append) moreFailed.value = true;
    else listError.value = "筛选通知失败，请重试";
  } finally {
    if (id === pageId) {
      notifyBusy.value = false;
      notifyLoadingMore.value = false;
    }
  }
}

async function loadNotices() {
  const id = ++panelId;
  invalidatePage();
  badgeId++;
  loading.value = true;
  listError.value = "";
  changed.value = false;
  try {
    const data = resultData(await getNoticePanel());
    if (id !== panelId) return;
    const tab = data.tabs.find(t => t.key === "notify");
    if (!tab) throw new Error("缺少通知分组");
    badgeId++;
    notices.value = data.tabs;
    generatedAt.value = data.generatedAt;
    noticesNum.value =
      tab.unread ?? tab.list.filter(n => n.read === false).length;
    badgeFailed.value = false;
    page = 1;
    needsReorder = false;
    if (!activeTab.value) activeKey.value = "notify";
    loading.value = false;
    if (scrollEl.value) scrollEl.value.scrollTop = 0;
    if (hasFilter.value && activeKey.value === "notify") loadFirstPage();
  } catch {
    if (id === panelId) listError.value = "通知中心加载失败，请重试";
  } finally {
    if (id === panelId) loading.value = false;
  }
}

function resetFilters() {
  keyword.value = "";
  unreadOnly.value = false;
  highPriorityOnly.value = false;
  level.value = "";
}
watch(activeKey, (_key, old) => {
  invalidatePage();
  listError.value = "";
  const resetting = hasFilter.value;
  const resetNotice = old === "notify" && resetting;
  resetFilters();
  if (scrollEl.value) scrollEl.value.scrollTop = 0;
  if (resetNotice) needsReorder = true;
  if (activeKey.value === "notify" && needsReorder && !resetting)
    loadFirstPage();
});
watch([keyword, unreadOnly, highPriorityOnly, level], ([kw], [prev]) => {
  if (activeKey.value === "notify")
    loadFirstPage(kw.trim() && kw !== prev ? 280 : 0);
});

function onNotifyScroll(e: Event) {
  if (activeKey.value !== "notify" || moreFailed.value || detailItem.value)
    return;
  const el = e.target as HTMLElement;
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40)
    void loadPage(true);
}

function openDrawer() {
  detailId++;
  detailItem.value = null;
  drawerVisible.value = true;
  void loadNotices();
}
function handleDrawerClosed() {
  if (drawerVisible.value) return;
  if (loading.value || changed.value) syncBadge();
  panelId++;
  detailId++;
  invalidatePage();
  loading.value = false;
  generatedAt.value = "";
  detailItem.value = null;
  detailQueue.value = [];
  notices.value = [];
  activeKey.value = "notify";
  resetFilters();
}

async function handleMarkRead(item: NoticeListItem, version?: number) {
  const key = String(item.id);
  if (
    item.type !== "notify" ||
    item.read !== false ||
    marking.has(key) ||
    actionLoading.value
  )
    return;
  marking.add(key);
  try {
    resultData(await markNoticeRead(getNoticeReadId(item), version));
    badgeId++;
    const tab = notices.value.find(t => t.key === "notify");
    const match = tab?.list.find(n => n.id === item.id);
    if (!tab || !match || loading.value || notifyBusy.value) {
      item.read = true;
      if (drawerVisible.value && !detailItem.value) await loadNotices();
      else await loadBadge();
      return;
    }
    if (match.read === false) {
      match.read = true;
      noticesNum.value = Math.max(0, noticesNum.value - 1);
      tab.unread = noticesNum.value;
      if (changed.value) syncBadge();
      if (unreadOnly.value) {
        tab.list = tab.list.filter(n => n.id !== item.id);
        tab.total = Math.max(0, (tab.total ?? tab.list.length + 1) - 1);
      }
    }
    item.read = true;
    // 服务端按未读优先排序，已读操作会移动后续页的边界。
    if (tab.hasMore || notifyLoadingMore.value) {
      invalidatePage();
      needsReorder = true;
      if (!detailItem.value && activeKey.value === "notify") loadFirstPage();
    }
  } catch {
    syncBadge(true);
    message("标记已读失败，请刷新后重试", { type: "error" });
  } finally {
    marking.delete(key);
  }
}

async function handleMarkAllRead() {
  if (!noticesNum.value || actionLoading.value) return;
  actionLoading.value = true;
  try {
    const count = resultData(await markAllNoticeRead());
    message(`已标记 ${count ?? noticesNum.value} 条通知为已读`, {
      type: "success"
    });
    if (drawerVisible.value) await loadNotices();
    else await loadBadge();
  } catch {
    message("全部已读失败，请重试", { type: "error" });
  } finally {
    actionLoading.value = false;
  }
}

function handleNoticeAction(item: NoticeListItem) {
  if (item.type === "notify") {
    savedScroll = scrollEl.value?.scrollTop ?? 0;
    detailQueue.value = groupNotices(filteredList.value).flatMap(
      group => group.list
    );
    void openNoticeDetail(item);
  } else if (item.path) {
    drawerVisible.value = false;
    navigateTo(router, item.path);
  }
}

async function openNoticeDetail(item: NoticeListItem) {
  const id = ++detailId;
  detailItem.value = item;
  detailData.value = null;
  detailLoading.value = true;
  detailFailed.value = false;
  try {
    const data = resultData(await visibleNotice(getNoticeReadId(item)));
    if (id !== detailId || !drawerVisible.value) return;
    if (!data) throw new Error("详情不可用");
    detailData.value = data;
    void handleMarkRead(item, data.version);
  } catch {
    if (id === detailId) detailFailed.value = true;
  } finally {
    if (id === detailId) detailLoading.value = false;
  }
}

function goDetailStep(step: number) {
  const item = detailQueue.value[detailIndex.value + step];
  if (item) void openNoticeDetail(item);
}
function closeDetail() {
  detailId++;
  detailItem.value = null;
  detailData.value = null;
  detailQueue.value = [];
  if (needsReorder) loadFirstPage();
  else
    void nextTick(() => {
      if (scrollEl.value) scrollEl.value.scrollTop = savedScroll;
    });
}

// 推送及恢复连接只更新角标。正在查阅的列表由用户决定何时同步，不打断阅读和翻页。
function syncBadge(signal = false) {
  if (signal && drawerVisible.value) changed.value = true;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    if (!document.hidden) void loadBadge();
  }, 300);
}
function onVisibilityChange() {
  if (!document.hidden) syncBadge();
}
let disconnected = false;
const noticeSocket = new NoticeSocket({
  getToken: () => getToken()?.accessToken,
  onMessage: msg => {
    if (msg.type === "NOTICE_CHANGED") syncBadge(true);
  },
  onStatus: status => {
    socketConnected.value = status === "open";
    if (status === "closed") disconnected = true;
    if (status === "open" && disconnected) {
      disconnected = false;
      syncBadge(true);
    }
  }
});
onMounted(() => {
  void loadBadge();
  noticeSocket.connect();
  document.addEventListener("visibilitychange", onVisibilityChange);
  pollTimer = setInterval(() => {
    if (!document.hidden && (!socketConnected.value || badgeFailed.value))
      void loadBadge();
  }, 5 * 60_000);
});
onBeforeUnmount(() => {
  noticeSocket.disconnect();
  document.removeEventListener("visibilitychange", onVisibilityChange);
  clearTimeout(pushTimer);
  clearInterval(pollTimer);
  clearTimeout(boundaryTimer);
  stateSeq++;
  invalidatePage();
  badgeId++;
  detailId++;
  panelId++;
});
</script>

<template>
  <button
    type="button"
    :class="[
      'notice-trigger',
      'navbar-bg-hover',
      'select-none',
      noticesNum !== 0 && 'mr-[10px]'
    ]"
    title="通知中心"
    :aria-label="
      badgeFailed
        ? '通知中心，未读数同步失败'
        : `通知中心，${noticesNum} 条未读`
    "
    @click="openDrawer"
  >
    <el-badge
      :value="badgeFailed ? '!' : noticesNum === 0 ? '' : noticesNum"
      :max="99"
    >
      <span class="notice-trigger__icon">
        <IconifyIconOffline :icon="BellIcon" />
      </span>
    </el-badge>
  </button>

  <el-drawer
    v-model="drawerVisible"
    direction="rtl"
    size="min(460px, 100vw)"
    title="通知中心"
    :with-header="false"
    class="notice-drawer"
    @closed="handleDrawerClosed"
  >
    <div class="notice-panel">
      <!-- ========== 一级视图：通知列表 ========== -->
      <template v-if="!detailItem">
        <header class="notice-panel__head">
          <div class="notice-panel__head-main">
            <h3 class="notice-panel__title">通知中心</h3>
            <p class="notice-panel__subtitle">
              <span v-if="badgeFailed">未读数同步失败</span>
              <b v-else-if="noticesNum" class="notice-panel__unread"
                >{{ noticesNum }} 条未读公告</b
              >
              <span v-else-if="!loading && !listError">暂无未读公告</span>
            </p>
          </div>
          <div class="notice-panel__head-actions">
            <el-tooltip content="刷新" placement="bottom">
              <el-button
                circle
                text
                size="small"
                :loading="loading"
                aria-label="刷新通知"
                @click="loadNotices()"
              >
                <IconifyIconOffline v-if="!loading" :icon="RefreshIcon" />
              </el-button>
            </el-tooltip>
            <el-button
              text
              size="small"
              type="primary"
              :loading="actionLoading"
              :disabled="
                noticesNum === 0 || loading || notifyBusy || !!listError
              "
              aria-label="全部已读"
              title="将全部可见公告标记为已读，包括筛选外的公告"
              @click="handleMarkAllRead"
            >
              <IconifyIconOffline
                v-if="!actionLoading"
                :icon="DoneIcon"
                class="mr-[3px]"
              />
              {{
                hasFilter || activeKey !== "notify"
                  ? "全部公告已读"
                  : "全部已读"
              }}
            </el-button>
            <el-button
              text
              size="small"
              aria-label="关闭"
              @click="drawerVisible = false"
            >
              关闭
            </el-button>
          </div>
        </header>

        <div v-if="notices.length && !listError" class="notice-panel__toolbar">
          <el-segmented
            v-model="activeKey"
            :options="segmentOptions"
            size="small"
            class="notice-panel__segmented"
          />
          <el-input
            v-model="keyword"
            clearable
            placeholder="搜索标题或内容"
            aria-label="搜索标题或内容"
          />
          <div class="notice-panel__filters">
            <el-checkbox
              v-if="activeKey === 'notify'"
              v-model="unreadOnly"
              size="small"
              label="只看未读"
            />
            <el-select
              v-if="activeKey === 'notify'"
              v-model="level"
              clearable
              size="small"
              style="width: 120px"
              placeholder="全部级别"
              aria-label="通知级别"
            >
              <el-option
                v-for="opt in levels"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
            <el-checkbox
              v-else-if="activeKey !== 'message'"
              v-model="highPriorityOnly"
              size="small"
              label="高优先级"
            />
            <el-button
              v-if="hasFilter"
              size="small"
              link
              type="primary"
              @click="resetFilters"
              >清空筛选</el-button
            >
            <span role="status" class="notice-panel__count">{{
              notifyBusy || loading ? "查询中…" : "共 " + resultCount + " 条"
            }}</span>
          </div>
          <el-button
            v-if="changed"
            size="small"
            plain
            type="primary"
            @click="loadNotices"
            >有更新，点击同步列表</el-button
          >
        </div>

        <div v-loading="loading || notifyBusy" class="notice-panel__body">
          <div v-if="listError" class="notice-panel__error" role="alert">
            {{ listError }}
            <el-button type="primary" text @click="loadNotices">重试</el-button>
            <el-button v-if="hasFilter" text @click="resetFilters"
              >清空筛选</el-button
            >
          </div>
          <div
            v-else-if="notices.length && !notifyBusy && !loading"
            ref="scrollEl"
            class="notice-panel__scroll"
            @scroll="onNotifyScroll"
          >
            <div class="notice-panel__list">
              <NoticeList
                :list="filteredList"
                :emptyText="emptyText"
                @action="handleNoticeAction"
                @mark-read="handleMarkRead"
              />
              <div
                v-if="activeKey === 'notify' && activeTab?.hasMore"
                class="notice-panel__more"
              >
                <span
                  v-if="notifyLoadingMore"
                  class="notice-panel__more-loading"
                >
                  加载中…
                </span>
                <el-button v-else type="primary" text @click="loadPage(true)">{{
                  moreFailed ? "加载失败，点击重试" : "加载更多"
                }}</el-button>
              </div>
            </div>
          </div>
        </div>

        <footer v-if="generatedAt" class="notice-panel__foot">
          <span :class="{ 'notice-panel__online': socketConnected }">{{
            socketConnected ? "实时推送已连接" : "定时同步"
          }}</span>
          <span>面板更新于 {{ generatedAt }}</span>
        </footer>
      </template>

      <!-- ========== 二级视图：公告详情（同抽屉内切换） ========== -->
      <template v-else>
        <header class="notice-panel__head is-detail">
          <el-button text size="small" @click="closeDetail">
            <IconifyIconOffline :icon="BackIcon" class="mr-[3px]" />
            返回列表
          </el-button>
          <div class="notice-panel__head-actions">
            <el-button
              text
              size="small"
              :disabled="!canPrevDetail"
              @click="goDetailStep(-1)"
            >
              上一条
            </el-button>
            <el-button
              text
              size="small"
              :disabled="!canNextDetail"
              @click="goDetailStep(1)"
            >
              下一条
            </el-button>
          </div>
        </header>

        <div
          :key="detailItem.id"
          v-loading="detailLoading"
          class="notice-panel__body is-detail"
        >
          <el-scrollbar class="notice-panel__scroll">
            <article v-if="detailData" class="notice-detail">
              <h3 class="notice-detail__title">
                {{ detailData.title || detailItem.title }}
              </h3>
              <div class="notice-detail__meta">
                <el-tag
                  v-if="
                    typeof detailData.priority === 'number' &&
                    detailData.priority >= 7
                  "
                  type="danger"
                  size="small"
                  effect="light"
                >
                  {{ detailData.priority >= 9 ? "紧急" : "警告" }}
                </el-tag>
                <span v-if="detailData.publishTime">
                  发布时间：{{ detailData.publishTime }}
                </span>
                <span v-else-if="detailItem.datetime">
                  {{ detailItem.datetime }}
                </span>
              </div>
              <NoticeBusiness
                :row="detailData"
                @navigate="drawerVisible = false"
              />
              <div class="notice-detail__content">
                {{ detailData.content || "暂无内容" }}
              </div>
              <AlertHandling
                v-if="detailData.alert && detailData.id"
                :id="detailData.id"
                :progress="detailData.alert"
                @changed="handleAlertChanged"
              />
            </article>
            <div
              v-else-if="detailFailed"
              class="notice-panel__error"
              role="alert"
            >
              公告详情加载失败
              <el-button
                text
                type="primary"
                @click="openNoticeDetail(detailItem)"
                >重试</el-button
              >
            </div>
          </el-scrollbar>
        </div>
      </template>
    </div>
  </el-drawer>
</template>

<style lang="scss" scoped>
.notice-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 48px;
  cursor: pointer;
  background: transparent;
  border: 0;

  .notice-trigger__icon {
    display: flex;
    font-size: 18px;
  }
}

:global(.notice-drawer .el-drawer__body) {
  padding: 0;
  overflow: hidden;
}

.notice-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* ---------- 头部 ---------- */
.notice-panel__head {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: var(--ra-space-xs);
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  &.is-detail {
    align-items: center;
  }
}

.notice-panel__head-main {
  min-width: 0;
}

.notice-panel__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
  color: var(--el-text-color-primary);
}

.notice-panel__subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.notice-panel__priority {
  color: var(--el-color-danger);
}

.notice-panel__unread {
  font-weight: 600;
  color: var(--el-color-danger);
}

.notice-panel__head-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 2px;
  align-items: center;

  :deep(.el-button + .el-button) {
    margin-left: 0;
  }
}

/* ---------- 工具栏 ---------- */
.notice-panel__toolbar {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 10px;
  padding: 12px 18px;
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notice-panel__segmented {
  width: 100%;
}

.notice-panel__count {
  margin-left: auto;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.notice-panel__filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-xs);
  align-items: center;

  :deep(.el-checkbox) {
    margin-right: 0;
  }
}

.notice-panel__error {
  padding: var(--ra-space-lg);
  font-size: var(--ra-font-base);
  text-align: center;
}

.notice-panel__online {
  color: var(--el-color-success);
}

/* ---------- 列表 ---------- */
.notice-panel__body {
  flex: 1;
  min-height: 0;

  &.is-detail {
    padding: 0;
  }
}

.notice-panel__scroll {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.notice-panel__more {
  padding: 10px 0 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.notice-panel__more-loading {
  color: var(--el-color-primary);
}

.notice-panel__list {
  padding: 12px 14px 16px;
}

.notice-panel__foot {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: var(--ra-space-2xs);
  justify-content: space-between;
  padding: 10px 18px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
  text-align: right;
  background: var(--el-fill-color-lighter);
  border-top: 1px solid var(--el-border-color-lighter);
}

/* ---------- 详情 ---------- */
.notice-detail {
  padding: 18px;
}

.notice-detail__title {
  margin: 0 0 12px;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}

.notice-detail__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  padding-bottom: 14px;
  margin-bottom: 16px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notice-detail__content {
  font-size: 14px;
  line-height: 1.8;
  color: var(--el-text-color-regular);
  word-break: break-word;
  white-space: pre-wrap;
}
</style>
