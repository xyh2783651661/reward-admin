import type { Origin } from "./business";
export interface AlertProgress {
  state: string;
  revision: string;
  operator?: string;
  time?: string;
  note?: string;
}
interface FormItemProps extends Origin {
  alert?: AlertProgress | null;
  openSeconds?: number | null;
  id?: string | number;
  title: string;
  content: string;
  noticeType: number | string; // 1=功能更新, 2=系统通知, 3=活动公告
  priority: number | string; // 4=信息, 5=普通, 7=警告, 9=紧急
  platformMask: number | string | Array<number>; // 1=Web, 2=Android, 4=iOS, 8=小程序 (can be combined)
  minVersion: string;
  publishTime: string;
  offlineTime: string;
  version?: number;
  stage?: string;
  currentReaders?: number;
  earlierReaders?: number;
  lastReadTime?: string;
  status: number | string; // 0=草稿, 1=已发布, 2=已撤回
}

interface FormProps {
  formInline: FormItemProps & { platformMask: number[] };
}

export type { FormItemProps, FormProps };
