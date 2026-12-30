import { http } from "@/utils/http";

type ApiResult<T> = {
  code: number;
  msg: string;
  success?: boolean;
  data: T;
};

type StatsMeta = {
  startDate: string;
  endDate: string;
  totalRecords: number;
  calculatedAt: string;
  cacheHit: string;
  timezone: string;
  metricVersion: string;
  dataThrough: string;
};

type AnalyticsResult<T> = {
  data: T;
  meta: StatsMeta;
};

// ==================== AI 调用分析 ====================

type ModelStats = {
  model: string;
  total: number;
  success: number;
  fail: number;
  failRate: number;
  avgCostMs: number;
  totalTokens: number;
  fallbackUsed: number;
};

type BizTypeStats = {
  bizType: string;
  count: number;
  percentage: number;
  avgCostMs: number;
  totalTokens: number;
  failCount: number;
  /** 该业务类型的成本（按当前单价估算） */
  cost?: number;
};

type MonthlyTrend = {
  month: string;
  total: number;
  success: number;
  fail: number;
  failRate: number;
  avgCostMs: number;
  totalTokens?: number;
  fallbackCount?: number;
  fallbackRate?: number;
  /** 当月成本（按当前单价估算） */
  cost?: number;
};

type FallbackChain = {
  id: number;
  model: string;
  status: string;
  fallbackTried: string;
  attemptCount: number;
  retryCount: number | null;
  costTimeMs: number;
  bizType: string;
  createdTime: string;
  errorMessage: string;
};

type FallbackPattern = {
  pattern: string;
  count: number;
  successCount: number;
  successRate: number;
};

type ProviderHealthCompare = {
  provider: string;
  healthStatus: string;
  healthReason: string;
  actualSuccess: number;
  actualFail: number;
  actualFailRate: number;
  mismatch: boolean;
};

/** 按实际模型的成本明细 */
export type ModelCostStats = {
  failedCalls?: number;
  failedTokens?: number;
  failedCost?: number | null;
  /** 供应商槽位；空串表示记录里没有供应商信息（按全局默认价计价） */
  provider?: string;
  model: string;
  calls: number;
  promptTokens: number;
  responseTokens: number;
  cost: number;
  currency?: string;
  /** false 表示该模型没配单价，cost=0 不代表不花钱 */
  priced: boolean;
};

/** 按天成本趋势 */
type DailyCost = {
  date: string;
  calls: number;
  totalTokens: number;
  cost: number;
};

type AnalyticsAiOverview = {
  totalCalls: number;
  successCount: number;
  failCount: number;
  successRate: number;
  failRate: number;
  avgCostMs: number;
  totalTokens: number;
  failedTokens?: number;
  incompleteUsageCalls?: number;
  lengthLimitedCalls?: number;
  unpricedTokens?: number;
  failedCostByCurrency?: Record<string, number>;
  fallbackTriggered: number;
  fallbackRate: number;
  fallbackSuccessRate: number;
  modelStats: ModelStats[];
  bizTypeStats: BizTypeStats[];
  monthlyTrend: MonthlyTrend[];
  slowCalls: Record<string, any>[];
  providerHealthCompare: ProviderHealthCompare[];
  fallbackChains?: FallbackChain[];
  fallbackPatterns?: FallbackPattern[];
  /** 总成本（按当前单价估算，非账单实付） */
  totalCost?: number;
  /** totalCost 的币种 */
  currency?: string;
  /** 各币种成本；多币种时不做汇率换算 */
  costByCurrency?: Record<string, number>;
  /** 是否已配置任何单价 */
  priceConfigured?: boolean;
  /** 未配单价的模型（按 token 量降序） */
  unpricedModels?: string[];
  modelCostStats?: ModelCostStats[];
  dailyTrend?: DailyCost[];
};

export function getAnalyticsAiOverview(range = 30) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsAiOverview>>>(
    "get",
    `/api/analytics/ai/overview?range=${range}`
  );
}

// ==================== 访问行为分析 ====================

type ApiLatencyStats = {
  uri: string;
  count: number;
  avgMs: number;
  p50: number;
  p95: number;
  p99: number;
  maxMs: number;
};

type ApiFailStats = {
  uri: string;
  total: number;
  failCount: number;
  failRate: number;
};

type IpStats = {
  ip: string;
  ipLocation: string;
  requestCount: number;
  distinctUris: number;
  firstSeen: string;
  lastSeen: string;
};

type ClientTypeStats = {
  browserType: string;
  count: number;
  percentage: number;
};

type DailyRequests = {
  date: string;
  effective: number;
  polling: number;
};

type HeatmapPoint = {
  weekday: number;
  hour: number;
  count: number;
};

type AnalyticsAccessOverview = {
  effectiveRequests: number;
  pollingRequests: number;
  uniqueIps: number;
  avgCostMs: number;
  failCount: number;
  failRate: number;
  apiLatency: ApiLatencyStats[];
  failApis: ApiFailStats[];
  topIps: IpStats[];
  clientTypes: ClientTypeStats[];
  dailyTrend: DailyRequests[];
  heatmap?: HeatmapPoint[];
  latencyBuckets?: LatencyBucket[];
  batchScripts?: BatchScript[];
};

type LatencyBucket = {
  bucket: string;
  count: number;
  percentage: number;
};

type BatchScript = {
  ip: string;
  ipLocation: string;
  uri: string;
  requestCount: number;
  zeroCostRate: number;
  firstSeen: string;
  lastSeen: string;
  spanMinutes: number;
  matched: boolean;
  reason: string;
};

export function getAnalyticsAccessOverview(range = 30) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsAccessOverview>>>(
    "get",
    `/api/analytics/access/overview?range=${range}`
  );
}

export function getAnalyticsAccessLatency(range = 30, uri?: string) {
  const uriParam = uri ? `&uri=${encodeURIComponent(uri)}` : "";
  return http.request<ApiResult<AnalyticsResult<ApiLatencyStats>>>(
    "get",
    `/api/analytics/access/latency?range=${range}${uriParam}`
  );
}

// ==================== 任务执行分析 ====================

type TaskStats = {
  timeout?: number;
  taskName: string;
  total: number;
  success: number;
  fail: number;
  partial: number;
  successRate: number;
  avgCostMs: number;
};

type TaskMonthlyTrend = {
  fail?: number;
  partial?: number;
  month: string;
  total: number;
  success: number;
  successRate: number;
  avgCostMs: number;
};

type FailTaskDetail = {
  taskCode?: string;
  executionId?: string;
  taskName: string;
  status: string;
  timeCost: number;
  startTime: string;
  exception: string;
};

export type ImageArchive = {
  taskCode?: string;
  executionId?: string;
  taskName: string;
  startTime: string;
  status: string;
  targetCount?: number | null;
  downloadedCount?: number | null;
  archivedCount?: number | null;
};

type AnalyticsTaskOverview = {
  recentImageArchives?: ImageArchive[];
  timeoutCount?: number;
  lockedCount?: number;
  skippedCount?: number;
  cancelledCount?: number;
  runningCount?: number;
  waitingCount?: number;
  totalTasks: number;
  successCount: number;
  failCount: number;
  partialCount: number;
  successRate: number;
  avgCostMs: number;
  taskStats: TaskStats[];
  monthlyTrend: TaskMonthlyTrend[];
  failTasks: FailTaskDetail[];
  partialTasks?: PartialTaskDetail[];
};

type PartialTaskDetail = {
  taskCode?: string;
  totalCount?: number;
  failedCount?: number;
  skippedCount?: number;
  pushFailedCount?: number;
  firstFailedStep?: string;
  executionId?: string;
  taskName: string;
  startTime: string;
  timeCost: number;
  detail: string;
  failedStepCount: number;
  totalStepCount: number;
};

export function getAnalyticsTaskExecution(range = 30) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsTaskOverview>>>(
    "get",
    `/api/analytics/task/execution?range=${range}`
  );
}

// ==================== 内容生产分析 ====================

type ContentSourceStats = {
  sourceKey: string;
  total: number;
  success: number;
  failed: number;
  empty: number;
  successRate: number;
  avgCostMs: number;
};

type AnalyticsContentOverview = {
  fetchTotal: number;
  fetchSuccess: number;
  fetchEmpty: number;
  fetchFailed: number;
  fetchSuccessRate: number;
  imageTotal: number;
  visionDone: number;
  visionFailed: number;
  visionPending: number;
  visionCoverage: number;
  sourceStats: ContentSourceStats[];
};

export function getAnalyticsContentProduction(range = 30) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsContentOverview>>>(
    "get",
    `/api/analytics/content/production?range=${range}`
  );
}

// ==================== 图片消费分析 ====================

type ChannelConsumption = {
  channel: string;
  count: number;
  distinctImages: number;
  percentage: number;
  activeDays: number;
  avgDaily: number;
};

type ImageBizTypeStats = {
  bizType: string;
  count: number;
  percentage: number;
};

type ImageDailyUsage = {
  date: string;
  total: number;
  counts: number[];
};

type ReuseBucket = {
  label: string;
  imageCount: number;
  percentage: number;
};

type TopImage = {
  dailyImageId: number;
  imageDate: string;
  source: string;
  authorName: string;
  useCount: number;
  channels: string;
  firstUsed: string;
  lastUsed: string;
};

type ImageDataQuality = {
  orphanRefs: number;
  deletedImageRefs: number;
  validRefs: number;
  message: string;
};

type SourceEfficiency = {
  source: string;
  stock: number;
  usedImages: number;
  useCount: number;
  coverageRate: number;
  avgUses: number;
  avgDownloadCostMs: number;
  useShare: number;
};

type OrientationStats = {
  orientation: string;
  stock: number;
  useCount: number;
  stockShare: number;
  useShare: number;
  demandIndex: number;
};

type FreshnessBucket = {
  label: string;
  count: number;
  percentage: number;
};

type AuthorStats = {
  author: string;
  useCount: number;
  imageCount: number;
  share: number;
};

type ChannelSourceCell = {
  channel: string;
  source: string;
  count: number;
};

type VisionImpact = {
  statusCode: string;
  statusLabel: string;
  stock: number;
  usedImages: number;
  coverageRate: number;
};

type WeekdayUsage = {
  weekday: number;
  label: string;
  count: number;
};

type SelectionEfficiency = {
  totalSelected: number;
  distinctImages: number;
  publishedImages: number;
  failedImages: number;
  otherImages: number;
  utilizationRate: number;
};

type AnalyticsImageConsumption = {
  totalUsageRecords: number;
  distinctImagesUsed: number;
  distinctImagesReferenced: number;
  activeImageTotal: number;
  coverageRate: number;
  reuseRate: number;
  avgUsesPerImage: number;
  unusedImageCount: number;
  maxUses: number;
  channelNames: string[];
  channelStats: ChannelConsumption[];
  bizTypeStats: ImageBizTypeStats[];
  dailyTrend: ImageDailyUsage[];
  reuseDistribution: ReuseBucket[];
  topImages: TopImage[];
  dataQuality: ImageDataQuality;
  sourceStats?: SourceEfficiency[];
  orientationStats?: OrientationStats[];
  freshnessDistribution?: FreshnessBucket[];
  authorStats?: AuthorStats[];
  channelSourceMatrix?: ChannelSourceCell[];
  visionImpact?: VisionImpact[];
  weekdayDistribution?: WeekdayUsage[];
  selectionEfficiency?: SelectionEfficiency;
};

export function getAnalyticsImageUsage(range = 90) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsImageConsumption>>>(
    "get",
    `/api/analytics/content/image-usage?range=${range}`
  );
}

// ==================== 发布链路分析 ====================

type PublishFailReason = {
  errorType: string;
  count: number;
  avgDurationMs: number;
};

type UploadStats = {
  platformCode: string;
  total: number;
  success: number;
  failed: number;
  successRate: number;
  avgDurationMs: number;
};

type AnalyticsPublishOverview = {
  totalPackages: number;
  publishedCount: number;
  failedCount: number;
  publishSuccessRate: number;
  failReasons: PublishFailReason[];
  uploadStats: UploadStats[];
  platformAiCost?: PlatformAiCost[];
  packageDailyTrend?: DailyPublish[];
};

type PlatformAiCost = {
  platformCode: string;
  contentCount: number;
  totalTokens: number;
  avgTokens: number;
  avgCostMs: number;
  failCount: number;
  failRate: number;
};

type DailyPublish = {
  date: string;
  published: number;
  failed: number;
};

export function getAnalyticsPublishOverview(range = 30) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsPublishOverview>>>(
    "get",
    `/api/analytics/publish/overview?range=${range}`
  );
}

// ==================== 邮件运营分析 ====================

type MailMonthlyTrend = {
  month: string;
  total: number;
  success: number;
  fail: number;
  successRate: number;
};

type MailTypeStats = {
  type: string;
  count: number;
  percentage: number;
};

type MailFailReason = {
  reason: string;
  count: number;
};

type AnalyticsMailOverview = {
  totalSent: number;
  successCount: number;
  failCount: number;
  successRate: number;
  monthlyTrend: MailMonthlyTrend[];
  typeStats: MailTypeStats[];
  failReasons: MailFailReason[];
};

export function getAnalyticsMailOverview(range = 90) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsMailOverview>>>(
    "get",
    `/api/analytics/mail/overview?range=${range}`
  );
}

// ==================== 学习成绩分析 ====================

type SubjectScoreStats = {
  subjectName: string;
  /** UX-W-R2 / P0-3：学段 + 科目 ID 分组，避免初高中同名数学合并 */
  stage?: string;
  subjectId?: number;
  count: number;
  avgScore: number;
  avgScoreRate: number;
  minScore: number;
  maxScore: number;
};

type ExamResult = {
  examName: string;
  examDate: string;
  stage: string;
  /** UX-W W1：奖励状态与金额分列；未开/待算/失败时 totalReward 为 null */
  rewardStatus: string;
  totalReward: number | null;
};

type RankPoint = {
  examDate: string;
  examName: string;
  rankValue: number;
  participantCount: number;
  /** UX-W W1：排名范围，跨范围不可比较 */
  rankScope?: string;
  /** UX-W W1/cases H+D：仅当与上一点同账号/学段/类型/范围时才可生成个人进退步 */
  comparableWithPrevious?: boolean;
};

type TargetGapStats = {
  subjectName: string;
  /** UX-W-R2 / P0-3：学段 + 科目 ID 分组 */
  stage?: string;
  subjectId?: number;
  count: number;
  avgScore: number;
  avgTarget: number;
  /** UX-W-R2 / P0-2：跨满分原始分差为 null，不当 0 */
  avgGap: number | null;
  /** 跨满分可比的百分点差（展示用，1 位小数） */
  avgGapPercentagePoints?: number | null;
  /** UX-W-R3：平均得分率差（未舍入，百分点），用于均值达标判定 */
  meanScoreRateGap?: number | null;
  /** UX-W-R3：平均得分率是否达到目标（未舍入差 >=0；未知为 null） */
  meanReached?: boolean | null;
  aboveCount: number;
  belowCount: number;
  achievementRate: number;
};

type ScoreTrendPoint = {
  examDate: string;
  examName: string;
  totalScore: number;
  /** UX-W W1：有科目缺满分时为 null，不得用偏小分母算 140% */
  totalFullScore: number | null;
  /** UX-W W1：缺满分时为 null，不是 0 */
  scoreRate: number | null;
  /** UX-W W1：仅计算成功场有金额（含 0），未开/待算/失败为 null */
  totalReward: number | null;
};

type AnalyticsRewardOverview = {
  totalExams: number;
  totalRewards: number;
  subjectStats: SubjectScoreStats[];
  examResults: ExamResult[];
  rankTrend?: RankPoint[];
  targetGapStats?: TargetGapStats[];
  scoreTrend?: ScoreTrendPoint[];
};

/**
 * UX-W W2：成绩趋势筛选回显（GET /exam/trend 的 filters 字段）。
 * 全部可选，用于返回列表/详情时保留筛选；缺字段按旧端行为处理。
 */
type ExamTrendFilters = {
  stage?: string;
  from?: string;
  to?: string;
  examType?: string;
  subjectName?: string;
  rankScope?: string;
  recentN?: number;
};

export function getAnalyticsRewardOverview(userId?: number) {
  if (userId !== undefined && (!Number.isSafeInteger(userId) || userId <= 0))
    throw new Error("奖励用户 ID 无效");
  return http.request<ApiResult<AnalyticsResult<AnalyticsRewardOverview>>>(
    "get",
    userId === undefined
      ? "/api/analytics/reward/overview"
      : `/api/analytics/reward/users/${userId}/overview`
  );
}

// ==================== Word Atlas 学习统计（R2 W4，只读） ====================

type WordAtlasDailyStat = {
  statDate: string;
  newWords: number;
  reviews: number;
  correct: number;
  activeSeconds: number;
};

type AnalyticsWordAtlasOverview = {
  startDate: string;
  endDate: string;
  /** 区间内复习事件次数（CARD_REVIEW 事件流，可与去重词卡数交叉核对） */
  reviewEventCount: number;
  /** 区间内去重词卡数（DISTINCT word_id） */
  distinctReviewedCards: number;
  reviewedTodayEvents: number;
  reviewedTodayCards: number;
  /** 当前卡片投影中今日到期数量（当前快照，非历史当日快照） */
  dueTodayCards: number;
  /** 当前卡片投影中已积压数量（当前快照） */
  overdueCards: number;
  totalCards: number;
  /** 今日日统计；当日无日统计行时为 null（不补猜） */
  todayNewWords: number | null;
  todayDayStatReviews: number | null;
  todayCorrect: number | null;
  dailyStats: WordAtlasDailyStat[];
  unavailableReasons: string[];
  historicalDueSnapshotAvailable: boolean;
  dueSnapshotNote: string;
};

export function getAnalyticsWordAtlasOverview(range = 30) {
  return http.request<ApiResult<AnalyticsResult<AnalyticsWordAtlasOverview>>>(
    "get",
    `/api/analytics/wordatlas/overview?range=${range}`
  );
}

// ==================== 交互事件聚合（R2 W4，默认关闭采集） ====================

type InteractionEventRow = {
  client: string | null;
  version: string | null;
  step: string;
  result: string;
  count: number;
  avgCostMs: number | null;
};

type InteractionEventSummary = {
  enabled: boolean;
  available: boolean;
  unavailableReason: string | null;
  recordedInRange: number;
  accepted: number;
  deduplicated: number;
  rejected: number;
  rows: InteractionEventRow[];
};

export function getInteractionEventSummary(range = 30) {
  return http.request<ApiResult<InteractionEventSummary>>(
    "get",
    `/api/analytics/interaction/summary?range=${range}`
  );
}

export type {
  AnalyticsAiOverview,
  AnalyticsWordAtlasOverview,
  WordAtlasDailyStat,
  InteractionEventRow,
  InteractionEventSummary,
  AnalyticsAccessOverview,
  AnalyticsTaskOverview,
  AnalyticsContentOverview,
  AnalyticsImageConsumption,
  ChannelConsumption,
  ImageBizTypeStats,
  ImageDailyUsage,
  ReuseBucket,
  TopImage,
  ImageDataQuality,
  SourceEfficiency,
  OrientationStats,
  FreshnessBucket,
  AuthorStats,
  ChannelSourceCell,
  VisionImpact,
  WeekdayUsage,
  SelectionEfficiency,
  AnalyticsPublishOverview,
  AnalyticsMailOverview,
  AnalyticsRewardOverview,
  ModelStats,
  BizTypeStats,
  MonthlyTrend,
  ProviderHealthCompare,
  ApiLatencyStats,
  ApiFailStats,
  IpStats,
  ClientTypeStats,
  DailyRequests,
  TaskStats,
  FailTaskDetail,
  PartialTaskDetail,
  PublishFailReason,
  UploadStats,
  MailMonthlyTrend,
  MailTypeStats,
  MailFailReason,
  SubjectScoreStats,
  ExamResult,
  RankPoint,
  TargetGapStats,
  ScoreTrendPoint,
  ExamTrendFilters,
  LatencyBucket,
  BatchScript,
  FallbackChain,
  FallbackPattern,
  PlatformAiCost,
  DailyPublish,
  StatsMeta
};
