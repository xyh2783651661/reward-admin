type AiCallRecordStatus =
  | "SUCCESS"
  | "FAIL"
  | "PROCESSING"
  | "FAILED"
  | "ERROR"
  | "RUNNING"
  | "PENDING"
  | string;

interface AiCallRecordPageReq {
  current: number;
  size: number;
  id?: number;
  bizType?: string;
  bizId?: string;
  model?: string;
  routeScene?: string;
  templateName?: string;
  status?: AiCallRecordStatus | "";
  finishReason?: string;
  operator?: string;
  traceId?: string;
  /** 按「供应商实际返回的模型」筛选（模糊匹配） */
  actualModel?: string;
  billingModel?: string;
  requestTime?: [string, string] | string[];
}

interface AiCallRecordPageItem {
  id: number;
  bizType: string;
  bizId: string;
  /** 兼容旧字段（后端已统一为 provider），列表仍可用 */
  model: string;
  /** 调用供应商（后端新字段，列表/详情权威字段） */
  provider?: string;
  routeScene?: string;
  routeReason?: string;
  estimatedCny?: number;
  templateName: string;
  status: AiCallRecordStatus;
  operator: string;
  traceId: string;
  errorMessage: string;
  costTimeMs?: number | null;
  promptTokens?: number | null;
  responseTokens?: number | null;
  /** 总 Token 数（后端新字段） */
  totalTokens?: number;
  /** 结束原因，如 stop / length / content_filter（后端新字段） */
  finishReason?: string;
  /** 请求侧模型 ID：我们让供应商用哪个模型 */
  remoteModel?: string;
  /** 供应商自报的「本次实际服务的模型」，可能与 remoteModel 不同 */
  actualModel?: string;
  /** 调用模式：0=同步，1=流式（后端新字段） */
  streamMode?: number;
  /** 配置的 max_tokens 上限（后端新字段） */
  maxTokens?: number;
  /** 故障转移重试次数（后端新字段） */
  retryCount?: number;
  /** 故障转移尝试过的供应商链路，逗号分隔（后端新字段） */
  fallbackTried?: string;
  /** 失败时的 Java 异常类全名（后端新字段） */
  exceptionClass?: string;
  createdTime: string;
  updatedTime: string;
}

interface AiCallRecordDetail {
  diagnosticsVisible?: boolean;
  prompt?: string;
  response?: string;
  stackTrace?: string;
  responseSource?: "CALL_RECORD" | "REWARD_ARCHIVE" | "EXAM_SUMMARY";
  id: number;
  bizType: string;
  bizId: string;
  /** 兼容旧字段（后端已统一为 provider），详情优先取 provider */
  model: string;
  /** 调用供应商（后端新字段，详情权威字段） */
  provider?: string;
  routeScene?: string;
  routeReason?: string;
  estimatedCny?: number;
  templateName: string;
  costTimeMs?: number | null;
  promptTokens?: number | null;
  responseTokens?: number | null;
  /** 总 Token 数（后端新字段） */
  totalTokens?: number;
  /** 结束原因，如 stop / length / content_filter（后端新字段） */
  finishReason?: string;
  status: AiCallRecordStatus;
  errorMessage: string;
  operator: string;
  traceId: string;
  /** 请求侧模型 ID：我们让供应商用哪个模型 */
  remoteModel?: string;
  /** 供应商自报的「本次实际服务的模型」，可能与 remoteModel 不同 */
  actualModel?: string;
  /** 调用模式：0=同步，1=流式（后端新字段） */
  streamMode?: number;
  /** 配置的 max_tokens 上限（后端新字段） */
  maxTokens?: number;
  /** 故障转移重试次数（后端新字段） */
  retryCount?: number;
  /** 故障转移尝试过的供应商链路，逗号分隔（后端新字段） */
  fallbackTried?: string;
  /** 失败时的 Java 异常类全名（后端新字段） */
  exceptionClass?: string;
  createdTime: string;
  updatedTime: string;
}

export type {
  AiCallRecordStatus,
  AiCallRecordPageReq,
  AiCallRecordPageItem,
  AiCallRecordDetail
};
