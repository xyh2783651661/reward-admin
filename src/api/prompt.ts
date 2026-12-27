import { requestDownload } from "@/utils/http/download";
import { http } from "@/utils/http";
import type { ApiResult, ApiPageResult } from "./types";

/** AI 提示词模板 */
export interface AiPromptTemplate {
  id: number;
  code: string;
  name: string;
  category: string;
  scene: string | null;
  content: string;
  contentFormat: string;
  language: string;
  modelHint: string | null;
  variablesSchema: string | null;
  outputSchema: string | null;
  version: number;
  status: number;
  builtin: number;
  sortOrder: number;
  tags: string | null;
  remark: string | null;
  createdBy: number | null;
  updatedBy: number | null;
  createdTime: string;
  updatedTime: string;
  deleted: number;
}

/** 列表查询 */
export interface AiPromptQuery {
  current?: number;
  size?: number;
  category?: string;
  status?: number;
  builtin?: number;
  code?: string;
  name?: string;
  keyword?: string;
}

/** 历史版本 */
export interface AiPromptVersion {
  id: number;
  templateId: number;
  code: string;
  version: number;
  content: string;
  contentFormat: string | null;
  variablesSchema: string | null;
  outputSchema: string | null;
  /** create / update / rollback */
  changeType: string;
  changeSummary: string | null;
  createdBy: number | null;
  createdTime: string | null;
  remark: string | null;
}

/** 回滚请求 */
export interface AiPromptRollbackReq {
  id: number;
  version: number;
}

/** 新增/编辑请求 */
export interface AiPromptReq {
  id?: number;
  code: string;
  name: string;
  category?: string;
  scene?: string;
  content: string;
  contentFormat?: string;
  language?: string;
  modelHint?: string;
  variablesSchema?: string;
  outputSchema?: string;
  status?: number;
  sortOrder?: number;
  tags?: string;
  remark?: string;
}

/** 测试渲染请求 */
export interface AiPromptTestRenderReq {
  code?: string;
  content?: string;
  variables?: Record<string, unknown>;
}

export const getAiPromptPage = (data?: AiPromptQuery) => {
  return http.request<ApiPageResult<AiPromptTemplate>>(
    "post",
    "/api/ai/prompts/page",
    { data }
  );
};

export const getAiPromptDetail = (id: number | string) => {
  return http.request<ApiResult<AiPromptTemplate>>(
    "get",
    `/api/ai/prompts/detail/${id}`
  );
};

export const addAiPrompt = (data?: AiPromptReq) => {
  return http.request<ApiResult<AiPromptTemplate>>(
    "post",
    "/api/ai/prompts/add",
    {
      data
    }
  );
};

export const updateAiPrompt = (data?: AiPromptReq) => {
  return http.request<ApiResult<AiPromptTemplate>>(
    "post",
    "/api/ai/prompts/update",
    { data }
  );
};

export const deleteAiPrompt = (id: number | string) => {
  return http.request<ApiResult>("delete", `/api/ai/prompts/${id}`);
};

export const refreshAiPromptCache = (code?: string) => {
  return http.request<ApiResult>("post", "/api/ai/prompts/refresh", {
    params: code ? { code } : undefined
  });
};

export const testRenderAiPrompt = (data?: AiPromptTestRenderReq) => {
  return http.request<ApiResult<string>>(
    "post",
    "/api/ai/prompts/test-render",
    {
      data
    }
  );
};

/** 导出 — 后端返回 JSON 文件下载流（application/json） */
export const exportAiPromptList = (ids?: Array<number | string>) => {
  const params = ids && ids.length > 0 ? { ids: ids.join(",") } : undefined;
  return requestDownload("get", "/api/ai/prompts/export", {
    params,
    json: true
  });
};

/** 历史版本列表（最新在前） */
export const getAiPromptVersions = (id: number | string) => {
  return http.request<ApiResult<AiPromptVersion[]>>(
    "get",
    `/api/ai/prompts/versions/${id}`
  );
};

/** 回滚到指定历史版本（后端会先存当前快照再生成 rollback 快照，历史可追溯） */
export const rollbackAiPrompt = (data: AiPromptRollbackReq) => {
  return http.request<ApiResult<AiPromptTemplate>>(
    "post",
    "/api/ai/prompts/rollback",
    { data }
  );
};
