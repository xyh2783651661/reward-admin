const stages: Record<string, string> = {
  PRIMARY: "小学",
  JUNIOR: "初中",
  SENIOR: "高中",
  HIGH: "高中"
};
const statuses: Record<string, string> = {
  NOT_APPLICABLE: "不适用",
  PENDING: "待计算",
  SUCCESS: "计算成功",
  FAILED: "计算失败",
  RECALCULATED_SUCCESS: "重算成功",
  RECALCULATED_FAILED: "重算失败"
};
export const stageLabel = (value: string) => stages[value] || value || "未记录";
export const rewardLabel = (value: string) =>
  statuses[value] || value || "待计算";
