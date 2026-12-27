import { requestDownload } from "@/utils/http/download";
import { http } from "@/utils/http";
import type { ApiResult, ApiListResult, ApiPageResult } from "./types";

// Reward Calculate (Web)
export const calculateReward = (data?: object) => {
  return http.request<ApiResult<Record<string, any>>>(
    "post",
    "/api/reward/calculate",
    { data }
  );
};

export const getRewardResult = (params?: object) => {
  return http.request<ApiResult<Record<string, any>>>(
    "get",
    "/api/reward/result",
    { params }
  );
};

export const getRewardCompare = (params?: object) => {
  return http.request<ApiResult<Record<string, any>>>(
    "get",
    "/api/reward/compare",
    { params }
  );
};

export const getRewardSubjects = (params?: object) => {
  return http.request<ApiListResult>("get", "/api/reward/subjects", {
    params
  });
};

export const deleteRewardResult = (id: string | number) => {
  return http.request<ApiResult>("delete", `/api/reward/${id}`);
};

export const batchDeleteRewardResults = (ids: Array<string | number>) => {
  return http.request<ApiResult>("delete", "/api/reward", { data: ids });
};

export const getRewardDownloadUrl = (id: string | number) => {
  return `/api/reward/download/${id}`;
};

export const uploadRewardAvatar = (id: string | number, file: File) => {
  const formData = new FormData();
  formData.append("id", String(id));
  formData.append("file", file);
  return http.request<ApiResult<Record<string, any>>>(
    "post",
    "/api/reward/avatar",
    {
      data: formData,
      headers: { "Content-Type": "multipart/form-data" }
    }
  );
};

// Reward Calculate (APK)
export const calculateRewardApk = (data?: object) => {
  return http.request<ApiResult<Record<string, any>>>(
    "post",
    "/api/reward-apk/calculate",
    { data }
  );
};

export const getRewardApkResult = (params?: object) => {
  return http.request<ApiResult<Record<string, any>>>(
    "get",
    "/api/reward-apk/result",
    { params }
  );
};

export const getRewardApkSubjects = (params?: object) => {
  return http.request<ApiListResult>("get", "/api/reward-apk/subjects", {
    params
  });
};

export const getRewardApkProfile = () => {
  return http.request<ApiResult<Record<string, any>>>(
    "get",
    "/api/reward-apk/profile"
  );
};

export const updateRewardApkProfile = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-apk/profile", { data });
};

export const uploadRewardApkAvatar = (file: File, id?: string | number) => {
  const formData = new FormData();
  formData.append("file", file);
  if (id !== undefined && id !== null) formData.append("id", String(id));
  return http.request<ApiResult<Record<string, any>>>(
    "post",
    "/api/reward-apk/avatar",
    {
      data: formData,
      headers: { "Content-Type": "multipart/form-data" }
    }
  );
};

export const deleteRewardApkResult = (id: string | number) => {
  return http.request<ApiResult>("delete", `/api/reward-apk/${id}`);
};

export const getRewardApkDownloadUrl = (id: string | number) => {
  return `/api/reward-apk/download/${id}`;
};

export const getRewardApkRuleDownloadUrl = () => {
  return "/api/reward-apk/download/rule";
};

export const getLastRewardApkVersion = () => {
  return http.request<ApiResult<Record<string, any>>>(
    "get",
    "/api/reward-apk/last-version"
  );
};

export const getRewardApkWebLatestDownloadUrl = () => {
  return "/api/reward-apk/web/download-latest";
};

export const getRewardApkAndroidLatestDownloadUrl = () => {
  return "/api/reward-apk/android/download-latest";
};

export const saveRewardApkVersion = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-apk/version-apk", {
    data
  });
};

// Reward Config
export const getRewardConfigList = (data?: object) => {
  return http.request<ApiPageResult>("post", "/api/reward-configs/page", {
    data
  });
};

export const addRewardConfig = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-configs/add", {
    data
  });
};

export const updateRewardConfig = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-configs/update", {
    data
  });
};

export const deleteRewardConfig = (
  id: number | string | null,
  rewardKey?: string
) => {
  if (id != null && id !== "") {
    return http.request<ApiResult>("delete", `/api/reward-configs/${id}`);
  }
  if (!rewardKey) return Promise.reject(new Error("缺少奖励规则标识"));
  return http.request<ApiResult>(
    "delete",
    `/api/reward-configs/by-key/${encodeURIComponent(rewardKey)}`
  );
};

export interface RewardRuleParam {
  name: string;
  label: string;
  type: "int" | "double";
  min: number;
  max: number;
  hint: string;
  value: number | string | null;
}

export interface RewardRuleItem {
  rewardKey: string;
  rewardType: string;
  rewardValue: number;
  description: string;
  condition: string | null;
  status: number;
  params: RewardRuleParam[];
}

export interface RewardRuleDiff {
  rewardKey: string;
  kind: string;
  field: string;
  from: string | null;
  to: string | null;
}

export interface RewardRuleVersion {
  versionNo: number | null;
  baseVersionNo: number | null;
  ruleCount: number;
  enabledCount: number;
  changeSummary: string;
  note: string | null;
  publishedBy: number | null;
  publishedTime: string | null;
  rulesDigest: string;
  active: boolean;
  rules: RewardRuleItem[];
  diff: RewardRuleDiff[];
}

export interface RewardRuleDraft extends RewardRuleVersion {
  revision: number;
  hasChanges: boolean;
  updatedTime: string | null;
  pendingDiff: RewardRuleDiff[];
  effectiveRules: RewardRuleItem[];
  effectiveVersionNo: number | null;
}

export interface RewardRuleChangeItem {
  rewardKey: string;
  removed?: boolean;
  rewardType?: string;
  rewardValue?: number;
  description?: string;
  condition?: string;
  status?: number;
}

export interface RewardRuleSimulationRequest {
  baseVersionNo: number | null;
  candidateDigest?: string;
  changes: RewardRuleChangeItem[];
  endDate?: string;
  stages?: string[];
}

export interface RewardSimulationMonth {
  month: string;
  examCount: number;
  totalCurrent: number;
  totalCandidate: number;
  delta: number;
}

export interface RewardSimulationRule {
  rewardKey: string;
  rewardType: string;
  description: string;
  hitCountCurrent: number;
  hitCountCandidate: number;
  amountCurrent: number;
  amountCandidate: number;
  delta: number;
}

export interface RewardSimulationResult {
  baseVersionNo: number | null;
  candidateDigest: string;
  simulationToken: string | null;
  draftRevision: number;
  expiresAt: string | null;
  candidateSummary: string;
  identicalRules: boolean;
  from: string;
  to: string;
  examCount: number;
  userCount: number;
  totalCurrent: number;
  totalCandidate: number;
  delta: number;
  avgCurrent: number;
  avgCandidate: number;
  medianCurrent: number;
  medianCandidate: number;
  p90Current: number;
  p90Candidate: number;
  zeroCountCurrent: number;
  zeroCountCandidate: number;
  increased: number;
  unchanged: number;
  decreased: number;
  historicalActual: number;
  historicalActualCount: number;
  monthly: RewardSimulationMonth[];
  rules: RewardSimulationRule[];
  notes: string[];
  generatedAt: string;
}

const ruleApi = "/api/reward-configs";
export const getRewardRuleVersions = () =>
  http.request<ApiListResult<RewardRuleVersion>>("get", `${ruleApi}/versions`);
export const getRewardRuleVersion = (versionNo: number) =>
  http.request<ApiResult<RewardRuleVersion>>(
    "get",
    `${ruleApi}/versions/${versionNo}`
  );
export const getRewardRuleParams = () =>
  http.request<ApiResult<Record<string, RewardRuleParam[]>>>(
    "get",
    `${ruleApi}/params`
  );
export const getRewardRuleDraft = () =>
  http.request<ApiResult<RewardRuleDraft>>("get", `${ruleApi}/draft`);
export const saveRewardRuleDraft = (data: {
  baseVersionNo: number | null;
  revision: number;
  changes: RewardRuleChangeItem[];
  note?: string;
}) =>
  http.request<ApiResult<RewardRuleDraft>>("post", `${ruleApi}/draft`, {
    data
  });
export const discardRewardRuleDraft = () =>
  http.request<ApiResult<RewardRuleDraft>>("delete", `${ruleApi}/draft`);
export const simulateRewardRules = (data: RewardRuleSimulationRequest) =>
  http.request<ApiResult<RewardSimulationResult>>(
    "post",
    `${ruleApi}/simulate`,
    { data }
  );
export const publishRewardRules = (data: {
  baseVersionNo: number | null;
  candidateDigest: string;
  simulationToken: string;
  note?: string;
}) =>
  http.request<ApiResult<RewardRuleVersion>>("post", `${ruleApi}/publish`, {
    data
  });

export const exportRewardConfigList = (data?: object) => {
  return requestDownload("post", "/api/reward-configs/export-excel", { data });
};

export const getRewardConfigRuleDownloadUrl = () => {
  return "/api/reward-configs/download/rule";
};

// Reward Config Options (rewardType, status, etc.)
export const getRewardConfigOptions = () => {
  return http.request<ApiResult<Record<string, any[]>>>(
    "get",
    "/api/reward-configs/options"
  );
};

// Reward Subject
export const getRewardSubjectList = (data?: object) => {
  return http.request<ApiPageResult>("post", "/api/reward-subjects/page", {
    data
  });
};

export const getRewardSubjectAllList = (data?: object) => {
  return http.request<ApiListResult>("post", "/api/reward-subjects/list", {
    data
  });
};

export const addRewardSubject = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-subjects/add", {
    data
  });
};

export const updateRewardSubject = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-subjects/update", {
    data
  });
};

export const deleteRewardSubject = (id: string | number) => {
  return http.request<ApiResult>("delete", `/api/reward-subjects/${id}`);
};

// Reward Subject Options (subjectType, stage, status, etc.)
export const getRewardSubjectOptions = () => {
  return http.request<ApiResult<Record<string, any[]>>>(
    "get",
    "/api/reward-subjects/options"
  );
};

// Reward User
export const getRewardUserList = (data?: object) => {
  return http.request<ApiListResult>("post", "/api/reward-users/list", {
    data
  });
};

export const getRewardUserPage = (data?: object) => {
  return http.request<ApiPageResult>("post", "/api/reward-users/page", {
    data
  });
};

export const addRewardUser = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-users/add", {
    data
  });
};

export const updateRewardUser = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-users/update", {
    data
  });
};

export const deleteRewardUser = (id: string | number) => {
  return http.request<ApiResult>("delete", `/api/reward-users/${id}`);
};

export const resetPwdRewardUser = (data?: object) => {
  return http.request<ApiResult>("post", "/api/reward-users/reset-pwd", {
    data
  });
};

/** 查询某个用户已绑定的角色 ID */
export const getRewardUserRoleIds = (id: string | number) => {
  return http.request<ApiListResult<number>>(
    "get",
    `/api/reward-users/${id}/roles`
  );
};

/** 给用户分配角色（全量覆盖，空数组表示清空） */
export const assignRewardUserRoles = (
  id: string | number,
  roleIds: Array<number>
) => {
  return http.request<ApiResult>("put", `/api/reward-users/${id}/roles`, {
    data: roleIds
  });
};

// Reward APK Versions
export const getRewardApkVersionsList = (data?: object) => {
  return http.request<ApiPageResult>("post", "/api/reward-apk/versions-page", {
    data
  });
};

/** 发布指定版本为稳定版（全量） */
export const publishRewardApkVersion = (id: number | string) => {
  return http.request<ApiResult>("post", `/api/reward-apk/publish/${id}`);
};

/** 撤回指定版本 */
export const yankRewardApkVersion = (id: number | string) => {
  return http.request<ApiResult>("post", `/api/reward-apk/yank/${id}`);
};

/** 更新版本发布策略（灰度放量 / 强制策略 / 最低版本 / 状态 / 更新日志） */
export const updateRewardApkRelease = (id: number | string, data?: object) => {
  return http.request<ApiResult>("post", `/api/reward-apk/release/${id}`, {
    data
  });
};

export const getRewardOptions = () => {
  return http.request<ApiResult<Record<string, any>>>("get", "/api/options");
};
