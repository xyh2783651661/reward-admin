import { http } from "@/utils/http";
import type {
  NoticeTabItem,
  NoticeListItem
} from "@/layout/components/lay-notice/data";
import type { ApiResult, ApiPageResult } from "./types";

type NoticeClientType = "web" | "android" | "ios" | "mini";

interface NoticePanelData {
  generatedAt: string;
  tabs: NoticeTabItem[];
}

/** 通知面板「通知」分组分页结果 */
interface NoticePageData {
  list: NoticeListItem[];
  total: number;
  unread: number;
  hasMore: boolean;
}

/** 通知面板轮询摘要（无条目列表） */
interface NoticePanelSummary {
  generatedAt: string;
  version: string;
  tabs: { key: string; name: string; total: number; unread: number }[];
}

interface NoticePanelOptions {
  clientType?: NoticeClientType;
}

/** 通知分页查询参数 */
interface NotifyPageParams {
  page?: number;
  size?: number;
  keyword?: string;
  unreadOnly?: boolean;
  priorityOnly?: boolean;
  priority?: number;
  clientType?: NoticeClientType;
}

// ==================== 通知面板 ====================
// 用户 ID 由后端 Sa-Token 登录态解析，前端不再透传 X-User-Id。
// X-Client-Type 已在 http 全局拦截器设置，这里仅在需要覆盖时传入。

const getNoticePanel = (options?: NoticePanelOptions) => {
  return http.request<ApiResult<NoticePanelData>>(
    "get",
    "/api/notifications/panel",
    {
      headers: options?.clientType
        ? { "X-Client-Type": options.clientType }
        : undefined
    }
  );
};

/** 通知面板「轮询摘要」：只返回各分组计数与版本号，约 200 字节，替代轮询时拉全量面板 */
const getNoticeSummary = () => {
  return http.request<ApiResult<NoticePanelSummary>>(
    "get",
    "/api/notifications/panel/summary"
  );
};

/** 通知面板「通知」分组分页加载（下滑加载更多），支持关键字/未读/高优先级过滤 */
const getNotifyPage = (params?: NotifyPageParams) => {
  const query: Record<string, unknown> = {
    page: params?.page ?? 1,
    size: params?.size ?? 20
  };
  if (params?.keyword) query.keyword = params.keyword;
  if (params?.unreadOnly !== undefined) query.unreadOnly = params.unreadOnly;
  if (params?.priority !== undefined) query.priority = params.priority;
  if (params?.priorityOnly !== undefined)
    query.priorityOnly = params.priorityOnly;

  return http.request<ApiResult<NoticePageData>>(
    "get",
    "/api/notifications/notify-page",
    {
      params: query,
      headers: params?.clientType
        ? { "X-Client-Type": params.clientType }
        : undefined
    }
  );
};

const markNotificationRead = (
  id: string | number,
  options?: NoticePanelOptions
) => {
  return http.request<ApiResult>("post", `/api/notifications/${id}/read`, {
    headers: options?.clientType
      ? { "X-Client-Type": options.clientType }
      : undefined
  });
};

const markAllNotificationsRead = (options?: NoticePanelOptions) => {
  return http.request<ApiResult<number>>(
    "post",
    "/api/notifications/read-all",
    {
      headers: options?.clientType
        ? { "X-Client-Type": options.clientType }
        : undefined
    }
  );
};

// ==================== 公告 CRUD ====================

/** 公告分页 */
export const getSysNoticePage = <T = Record<string, any>>(data?: object) => {
  return http.request<ApiPageResult<T>>("post", "/api/notice/sysNotice/page", {
    data
  });
};

/** 公告筛选选项（类型、优先级、平台、状态等） */
export const getSysNoticeOptions = () => {
  return http.request<ApiResult<Record<string, any[]>>>(
    "get",
    "/api/notice/sysNotice/options"
  );
};

/** 公告详情 */
export const getSysNoticeDetail = (id: string | number) => {
  return http.request<ApiResult<Record<string, any>>>(
    "get",
    `/api/notice/sysNotice/${id}`
  );
};

/** 新增公告 */
export const addSysNotice = (data?: object) => {
  return http.request<ApiResult>("post", "/api/notice/sysNotice", { data });
};

/** 修改公告 */
export const updateSysNotice = (data?: object) => {
  return http.request<ApiResult>("put", "/api/notice/sysNotice", { data });
};

/** 删除公告 */
export const deleteSysNotice = (id: string | number, version?: number) => {
  return http.request<ApiResult>("delete", "/api/notice/sysNotice/" + id, {
    params: { version }
  });
};

export const publishSysNotice = (id: string | number, version?: number) =>
  http.request<ApiResult<{ stage: string }>>(
    "post",
    "/api/notice/sysNotice/" + id + "/publish",
    { params: { version } }
  );

export const withdrawSysNotice = (id: string | number, version?: number) =>
  http.request<ApiResult>("post", "/api/notice/sysNotice/" + id + "/withdraw", {
    params: { version }
  });

export const noticeOverview = () =>
  http.request<ApiResult<Record<string, number>>>(
    "get",
    "/api/notice/sysNotice/overview"
  );

export const noticeHistory = <T>(id: string | number, current: number) =>
  http.request<ApiPageResult<T>>(
    "get",
    "/api/notice/sysNotice/" + id + "/history",
    { params: { current } }
  );

export const noticeReadState = () =>
  http.request<ApiResult<{ unread: number; refreshAfterMs?: number }>>(
    "get",
    "/api/admin/notice/read/state"
  );
export const visibleNotice = (id: string | number) =>
  http.request<ApiResult<Record<string, any>>>(
    "get",
    "/api/admin/notice/read/" + id + "/detail"
  );

// ==================== 用户已读状态（admin 后台，走 Sa-Token 登录态） ====================

/** 标记单个公告已读 */
export const markNoticeRead = (noticeId: string | number, version?: number) => {
  return http.request<ApiResult>(
    "post",
    `/api/admin/notice/read/${noticeId}/mark`,
    { params: { version } }
  );
};

/** 批量标记已读 */
export const batchMarkNoticeRead = (ids?: Array<string | number>) => {
  return http.request<ApiResult>("post", "/api/admin/notice/read/batch-mark", {
    data: ids
  });
};

/** 一键全部已读 */
export const markAllNoticeRead = () => {
  return http.request<ApiResult<number>>(
    "post",
    "/api/admin/notice/read/mark-all"
  );
};

/** 获取未读数 */
export const getUnreadCount = () => {
  return http.request<ApiResult<number>>(
    "get",
    "/api/admin/notice/read/unread-count"
  );
};

export {
  getNoticePanel,
  getNoticeSummary,
  getNotifyPage,
  markNotificationRead,
  markAllNotificationsRead
};
export type {
  NoticeClientType,
  NoticePanelData,
  NoticePanelSummary,
  NoticePanelOptions,
  NoticePageData,
  NotifyPageParams
};

export const noticeRecords = <T>(
  kind: "operations" | "signals" | "readers",
  params: Record<string, unknown>
) =>
  http.request<ApiPageResult<T>>(
    "get",
    "/api/notice/sysNotice/records/" + kind,
    { params }
  );

export interface AlertDashboard {
  pending: number;
  processing: number;
  overdue: number;
  openedToday: number;
  closedToday: number;
  averageSeconds: number | null;
  overdueHours: number;
  generatedAt: string;
}
export const alertDashboard = () =>
  http.request<ApiResult<AlertDashboard>>(
    "get",
    "/api/notice/sysNotice/alerts/dashboard"
  );

export const alertSummary = () =>
  http.request<ApiResult<Record<string, number>>>(
    "get",
    "/api/notice/sysNotice/alerts/summary"
  );
export const handleNoticeAlert = <T>(
  id: string | number,
  data: { revision: string; action: string; note: string }
) =>
  http.request<ApiResult<T>>("post", "/api/notice/sysNotice/alerts/" + id, {
    data
  });
