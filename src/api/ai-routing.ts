import { http } from "@/utils/http";
import type { ApiResult } from "./types";

export type Endpoint = {
  code: string;
  baseUrl: string;
  configured: boolean;
  freeModels: string[];
};
export type Provider = Pick<Endpoint, "code" | "baseUrl"> & {
  enabled: boolean;
  rpm: number;
  tpm: number;
  daily: number;
  monthly: number;
};
export type Model = {
  provider: string;
  name: string;
  enabled: boolean;
  free: boolean;
  context: number;
  daily: number;
  priority: number;
  capabilities: string[];
};
export type Route = {
  scene: string;
  strategy: string;
  candidates: string[];
  allowPaid: boolean;
  paidFallback: boolean;
  attempts: number;
  timeoutMs: number;
  budgetMs: number;
  maxTokens: number;
  daily: number;
};
export type Policy = {
  revision: number;
  monthlyCny: number;
  dailyPerUser: number;
  providers: Provider[];
  models: Model[];
  routes: Route[];
};
export type Metric = {
  scope: string;
  calls: number;
  todayCalls: number;
  successes: number;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  costCny: number;
  fallbacks: number;
  trips: number;
  blockedUntil: number;
  lastOk?: number;
  lastFail?: number;
};
export type Dashboard = {
  endpoints: Endpoint[];
  policy: Policy;
  scenes: string[];
  metrics: Metric[];
  p95Ms?: number;
};
const url = "/api/ai/routing";
export const loadRouting = () => http.request<ApiResult<Dashboard>>("get", url);
export const loadUserUsage = (userId: string) =>
  http.request<ApiResult<Metric[]>>("post", url + "/user-usage", {
    data: { userId }
  });
export const publishRouting = (data: Policy) =>
  http.request<ApiResult<Policy>>("put", url, { data });
export const probeModel = (key: string, revision: number) =>
  http.request<
    ApiResult<{ success: boolean; reason: string; traceId: string }>
  >("post", url + "/probe", { params: { key, revision } });
