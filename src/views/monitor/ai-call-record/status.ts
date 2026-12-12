import type { AiCallRecordStatus } from "./types";

export function getStatusType(status?: AiCallRecordStatus) {
  const normalized = `${status ?? ""}`.toUpperCase();

  if (normalized === "SUCCESS") return "success";
  if (["FAIL", "FAILED", "ERROR"].includes(normalized)) return "danger";
  if (["RUNNING", "PROCESSING", "STREAMING"].includes(normalized))
    return "warning";
  if (["PENDING", "WAITING", "INIT", "CANCELLED"].includes(normalized))
    return "info";
  return "primary";
}
