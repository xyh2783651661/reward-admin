export function deliveryAdvice(code?: string) {
  switch (code) {
    case "SMTP_535":
    case "SMTP_AUTH_FAILED":
      return "检查发信账号、授权码和服务商配置";
    case "SMTP_550":
    case "SMTP_551":
    case "SMTP_553":
    case "SMTP_RECIPIENT_REJECTED":
      return "检查收件地址、邮箱状态和拒收规则";
    case "INVALID_MAIL_REQUEST":
      return "核对邮件格式、附件和收件人";
    case "SEND_RESULT_UNKNOWN":
    case "SEND_STATUS_WRITEBACK_FAILED":
      return "可能已经投递，先核实服务商记录";
    case "MANUAL_NOT_ACCEPTED":
      return "人工核实未接收，排除故障后再重试";
    case "MAX_RETRIES_EXCEEDED":
      return "已达自动重试上限，检查服务状态和限流";
    case "MAIL_PROVIDER_FATAL":
      return "检查服务商账号、额度和接口配置";
  }
  if (code?.startsWith("SMTP_4")) return "服务商暂时拒绝，检查限流和可用性";
  return "查看发送记录，核对原因后再处理";
}
export function invalidLabel(reason: string) {
  return (
    (
      {
        MISSING_EMAIL: "缺少邮箱",
        INVALID_EMAIL: "邮箱格式错误",
        DUPLICATE_EMAIL: "重复邮箱"
      } as Record<string, string>
    )[reason] || reason
  );
}
export function canProcess(status: number) {
  return [3, 4, 6].includes(status);
}
