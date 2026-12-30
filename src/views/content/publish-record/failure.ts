type Report = { errorType?: string; message?: string; status: string };
export function needsAuthorization(row: Report) {
  if (row.status !== "failed" || row.message?.includes("内容校验"))
    return false;
  return (
    ["auth", "account"].includes(row.errorType || "") ||
    /登录|授权|签名|oauth|cookie/i.test(row.message || "")
  );
}
// 后端回滚时也不直接渲染旧客户端的 stderr。
export function failureSummary(row: Report) {
  const text = (row.message ?? "").trim();
  if (!text) return "未上报原因，请按流水编号和执行时间核对平台结果";
  if (/[\/\\]|\n|token|cookie|password|secret|authorization/i.test(text)) {
    return needsAuthorization(row)
      ? "请核对发布账号、登录态与鉴权配置"
      : "请按流水编号与执行时间查阅受限日志";
  }
  return text;
}
