import dayjs from "dayjs";

export type NoticeTabKey = "notify" | "message" | "todo";

export interface NoticeListItem {
  id: string | number;
  noticeId?: string | number;
  avatar?: string;
  title: string;
  datetime: string;
  occurredAt?: string;
  type: NoticeTabKey;
  description: string;
  status?: "primary" | "success" | "warning" | "info" | "danger";
  extra?: string;
  path?: string;
  read?: boolean;
  actionText?: string;
}

export interface NoticeTabItem {
  key: NoticeTabKey;
  name: string;
  list: NoticeListItem[];
  emptyText: string;
  /** 分组数据总量（过滤后口径），用于「共 N 条」展示 */
  total?: number;
  /** 分组未读数，用于角标统计（notify 为全部可见公告未读，不过滤） */
  unread?: number;
  /** 是否还有更多可加载（notify 超过首页时为 true） */
  hasMore?: boolean;
}

/** 列表和详情翻页使用相同的日历分组顺序。 */
export function groupNotices(list: NoticeListItem[]) {
  const now = dayjs();
  const groups = new Map<string, NoticeListItem[]>();
  list.forEach(item => {
    const date = dayjs(item.occurredAt || item.datetime || null);
    let label = "其他时间";
    if (date.isValid()) {
      label = "更早";
      if (date.isSame(now, "day")) label = "今天";
      else if (date.isSame(now.subtract(1, "day"), "day")) label = "昨天";
    }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(item);
  });
  return ["今天", "昨天", "更早", "其他时间"]
    .map(label => ({ label, list: groups.get(label) || [] }))
    .filter(group => group.list.length > 0);
}
