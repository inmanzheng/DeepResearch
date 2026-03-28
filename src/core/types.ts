/**
 * DeepResearch 核心类型定义
 */

/** 定时循环研究的频率 */
export type ScheduleInterval = "30m" | "1d" | "3d" | "7d";

/** 定时循环研究配置 */
export interface ScheduleConfig {
  /** 是否启用定时循环 */
  enabled: boolean;
  /** 循环间隔 */
  interval: ScheduleInterval;
  /** 下一次执行时间（ISO 字符串） */
  nextRunAt?: string;
  /** 上一次执行时间（ISO 字符串） */
  lastRunAt?: string;
  /** 已执行的循环次数 */
  completedCycles: number;
  /** 是否暂停中 */
  paused: boolean;
}

/** 用户输入的研究请求 */
export interface ResearchRequest {
  /** 研究主题 */
  topic: string;
  /** 研究目的 — 你想达成什么 */
  purpose?: string;
  /** 你的角色/立场 */
  role?: string;
  /** 搜索迭代轮数上限 */
  maxRounds?: number;
  /** 每轮最大搜索词数 */
  maxQueriesPerRound?: number;
  /** 输出语言 */
  language?: "zh" | "en";
  /** 定时循环配置 */
  schedule?: {
    enabled: boolean;
    interval: ScheduleInterval;
  };
  /** 用户自定义的搜索平台列表（若不指定则使用默认全部） */
  customSources?: SearchSource[];
}

/** 用户对搜索方向的编辑操作 */
export interface DirectionEdit {
  /** 编辑后的搜索维度 */
  dimensions: SearchDimension[];
  /** 用户添加的额外说明或约束 */
  userNotes?: string;
  /** 用户自定义的搜索平台 */
  customSources?: SearchSource[];
}

/** 搜索维度 — 从哪些角度拆解 */
export interface SearchDimension {
  /** 维度名称，如 "竞品动态" */
  name: string;
  /** 维度描述 */
  description: string;
  /** 该维度下的搜索查询 */
  queries: SearchQuery[];
}

/** 单个搜索查询 */
export interface SearchQuery {
  /** 搜索关键词 */
  keyword: string;
  /** 来源平台 */
  source: SearchSource;
  /** 语言 */
  lang?: string;
  /** 该查询属于哪个维度 */
  dimension: string;
}

/** 搜索来源 */
export type SearchSource =
  | "google_news"
  | "hackernews"
  | "arxiv"
  | "wikipedia"
  | "bloomberg"
  | "bbc"
  | "reddit"
  | "twitter"
  | "zhihu"
  | "weibo"
  | "bilibili"
  | "xiaohongshu"
  // ── 产品分析类（NEW）──
  | "producthunt"    // Product Hunt: 新产品发现、产品能力对比
  | "techcrunch"     // TechCrunch: 产品评测、功能分析、科技公司动态
  | "36kr"           // 36氪: 国内产品分析、商业模式拆解
  | "github"         // GitHub: 开源方案、SDK/API 能力对比
  // ── 视频/多媒体类 ──
  | "youtube"        // YouTube: 产品演示、评测视频、技术讲座、Demo 展示
  | "web_search";    // fallback: 通用 Web 搜索

/** 搜索结果 */
export interface SearchResult {
  /** 来源查询 */
  query: SearchQuery;
  /** 标题 */
  title: string;
  /** URL */
  url: string;
  /** 摘要/正文片段 */
  snippet: string;
  /** 作者 */
  author?: string;
  /** 评分/热度 */
  score?: number;
  /** 来源平台名称 */
  sourceName: string;
  /** 搜索时间 */
  searchedAt: string;
  // ── Content Fetcher 深入读取后填充的字段 ──
  /** 全文内容（web_fetch 获取的原文 markdown） */
  fullContent?: string;
  /** 从页面提取的图片 URL 列表 */
  images?: string[];
  /** 从页面提取的视频 URL 列表（YouTube embed 等） */
  videos?: string[];
  /** 内容抓取时间 */
  fetchedAt?: string;
}

/** 分析后的洞察 */
export interface Insight {
  /** 来源搜索结果 */
  source: SearchResult;
  /** 相关性评分 0-10 */
  relevanceScore: number;
  /** "So What" — 这条信息对你的目标意味着什么 */
  soWhat: string;
  /** 关键事实 */
  keyFacts: string[];
  /** 发现的新线索 — 可能生成新搜索词 */
  newLeads: string[];
  // ── 产品细节字段（Content Fetcher + Deep Analyze 填充） ──
  /** 产品功能列表 */
  features?: string[];
  /** 产品截图/相关图片 URL */
  images?: string[];
  /** 产品演示/相关视频 URL */
  videos?: string[];
  /** 定价信息 */
  pricing?: string;
  /** 产品细节（结构化补充信息） */
  productDetails?: {
    /** 产品名称 */
    name?: string;
    /** 产品定位/一句话描述 */
    tagline?: string;
    /** 核心功能列表 */
    coreFeatures?: string[];
    /** 目标用户群 */
    targetAudience?: string;
    /** 技术栈/API */
    techStack?: string[];
    /** 用户评价摘要 */
    userFeedback?: string;
  };
}

/** 被筛选舍弃的条目 */
export interface RejectedItem {
  /** 原始搜索结果 */
  result: SearchResult;
  /** 舍弃原因 */
  reason: string;
}

/** 筛选统计 */
export interface FilterStats {
  /** 输入总数 */
  totalInput: number;
  /** 通过筛选数 */
  acceptedCount: number;
  /** 舍弃数 */
  rejectedCount: number;
  /** 通过率 */
  acceptRate: number;
}

/** 搜索轮次记录 */
export interface SearchRound {
  /** 第几轮 */
  round: number;
  /** 该轮的搜索维度 */
  dimensions: SearchDimension[];
  /** 该轮的搜索结果（筛选前的原始结果） */
  results: SearchResult[];
  /** 筛选后保留的结果 */
  filteredResults?: SearchResult[];
  /** 被舍弃的结果及原因 */
  rejectedResults?: RejectedItem[];
  /** 筛选统计 */
  filterStats?: FilterStats;
  /** 该轮的洞察分析 */
  insights: Insight[];
  /** 该轮发现的新线索 */
  newLeads: string[];
}

/** 最终研究报告 */
export interface ResearchReport {
  /** 研究请求 */
  request: ResearchRequest;
  /** 所有搜索轮次 */
  rounds: SearchRound[];
  /** 执行摘要 */
  executiveSummary: string;
  /** 关键发现 */
  keyFindings: KeyFinding[];
  /** 竞品矩阵（如适用） */
  competitorMatrix?: CompetitorEntry[];
  /** 趋势分析 */
  trends: string[];
  /** 风险与机会 */
  risksAndOpportunities: { risks: string[]; opportunities: string[] };
  /** 行动建议 */
  actionItems: string[];
  /** 总搜索数 */
  totalSearches: number;
  /** 总信息源数 */
  totalSources: number;
  /** 生成时间 */
  generatedAt: string;
}

/** 关键发现 */
export interface KeyFinding {
  /** 发现标题 */
  title: string;
  /** 发现内容 */
  content: string;
  /** 重要性 1-5 */
  importance: number;
  /** 来源 */
  sources: string[];
}

/** 竞品矩阵条目 */
export interface CompetitorEntry {
  /** 竞品名称 */
  name: string;
  /** 最新动态 */
  recentMoves: string[];
  /** 威胁等级 */
  threatLevel: "high" | "medium" | "low";
  /** 备注 */
  notes: string;
}

// ─── Prompt 交互协议类型（Web APP ↔ CodeBuddy） ───

/** Prompt 阶段枚举 */
export type PromptStage =
  | "decompose"      // 方向分解
  | "search"         // 搜索执行
  | "deep_dive"      // 深入研究
  | "report"         // 报告生成
  | "feedback";      // 反馈微调

/** 统一的 Prompt 包装结构 — Web APP 生成，用户复制到 CodeBuddy */
export interface PromptPackage {
  /** Skill 标识 */
  skill: `deep-research-${PromptStage}`;
  /** 版本号 */
  version: "1.0";
  /** 任务上下文 */
  context: {
    taskId: string;
    topic: string;
    purpose?: string;
    role?: string;
  };
  /** 阶段特定的载荷 */
  payload: Record<string, unknown>;
}

/** 统一的结果包装结构 — CodeBuddy 输出，用户粘贴回 Web APP */
export interface ResultPackage<T = Record<string, unknown>> {
  /** Skill 标识 */
  skill: `deep-research-${PromptStage}`;
  /** 版本号 */
  version: "1.0";
  /** 任务 ID */
  taskId: string;
  /** 执行是否成功 */
  success: boolean;
  /** 阶段特定的结果数据 */
  data: T;
  /** 错误信息（success=false 时） */
  error?: string;
}

/** 各阶段的结果 data 类型 */
export interface DecomposeResultData {
  dimensions: SearchDimension[];
}

export interface SearchResultData {
  items: SearchResultItem[];
  rounds: SearchRound[];
}

export interface DeepDiveResultData {
  rounds: SearchRound[];
  insights: Insight[];
}

export interface ReportResultData {
  report: {
    executiveSummary: string;
    keyFindings: KeyFinding[];
    competitorMatrix?: CompetitorEntry[];
    trends: string[];
    risksAndOpportunities: { risks: string[]; opportunities: string[] };
    actionItems: string[];
  };
}

export interface FeedbackResultData {
  dimensions: SearchDimension[];
}

// ─── Web API 类型 ───

/** 研究任务阶段状态 */
export type ResearchStatus =
  // ── 传统自闭环模式（向后兼容 CLI）──
  | "decomposing"          // 正在分解搜索方向
  | "awaiting_direction"   // 搜索方向已生成，等待用户确认/编辑
  | "searching"            // 搜索阶段进行中
  | "awaiting_selection"   // 搜索完成，等待用户选择
  | "deep_diving"          // 深入研究进行中
  | "reporting"            // 报告生成中
  | "completed"            // 全部完成
  | "failed"               // 失败
  // ── Prompt 模式（Web APP ↔ CodeBuddy）──
  | "prompt_decompose_ready"      // 方向分解 Prompt 已生成，等用户复制到 CodeBuddy
  | "awaiting_decompose_result"   // 等用户粘贴方向分解结果
  | "prompt_search_ready"         // 搜索执行 Prompt 已生成
  | "awaiting_search_result"      // 等用户粘贴搜索结果
  | "prompt_deepdive_ready"       // 深入研究 Prompt 已生成
  | "awaiting_deepdive_result"    // 等用户粘贴深入研究结果
  | "prompt_report_ready"         // 报告生成 Prompt 已生成
  | "awaiting_report_result";     // 等用户粘贴报告结果

/** 研究任务（用于 API 列表和详情） */
export interface ResearchTask {
  /** 目录名，如 "2026-03-27-线上支付行业-微信支付份额" */
  id: string;
  /** 研究主题 */
  topic: string;
  /** 研究目的 */
  purpose?: string;
  /** 角色 */
  role?: string;
  /** 状态 */
  status: ResearchStatus;
  /** 失败时的阶段（用于重试） */
  failedAt?: "searching" | "deep_diving" | "reporting";
  /** 失败原因 */
  failedReason?: string;
  /** 创建时间 */
  createdAt: string;
  /** 总搜索数 */
  totalSearches?: number;
  /** 总来源数 */
  totalSources?: number;
  /** 搜索轮数 */
  rounds?: number;
  /** 关键洞察数 */
  insightCount?: number;
  /** 已完成的循环次数 */
  cycleCount?: number;
  /** 当前循环配置 */
  config?: ResearchConfig;
  /** 定时循环研究配置 */
  schedule?: ScheduleConfig;
}

/** 供前端展示和选择的搜索结果条目 */
export interface SearchResultItem {
  /** 唯一标识（用于选择） */
  id: string;
  /** 标题 */
  title: string;
  /** URL */
  url: string;
  /** 摘要/正文片段 */
  snippet: string;
  /** 来源平台名称 */
  sourceName: string;
  /** 搜索时间 */
  searchedAt: string;
  /** 所属搜索维度 */
  dimension: string;
  /** 相关性评分 0-10 */
  relevanceScore: number;
  /** AI 推荐标记（score ≥ 8 自动预选） */
  recommended: boolean;
  /** "So What" — 这条信息对目标意味着什么 */
  soWhat: string;
  /** 关键事实 */
  keyFacts: string[];
}

/** 用户选择提交 */
export interface UserSelection {
  /** 用户勾选的条目 ID 列表 */
  selectedIds: string[];
  /** 提交时间 */
  submittedAt: string;
}

/** 研究运行配置（可在运行中动态调整） */
export interface ResearchConfig {
  /** 搜索迭代轮数上限 */
  maxRounds: number;
  /** 每轮最大搜索词数 */
  maxQueriesPerRound: number;
  /** 并发搜索数 */
  concurrency: number;
  /** 循环间隔（秒），0 表示不自动循环 */
  cycleIntervalSeconds: number;
  /** 研究目的（可中途调整） */
  purpose?: string;
  /** 角色（可中途调整） */
  role?: string;
}

/** SSE 进度事件 */
export type ProgressEvent =
  | { type: "round_start"; round: number; totalRounds: number }
  | { type: "decompose_done"; dimensions: number; queries: number }
  | { type: "search_progress"; completed: number; total: number; keyword: string }
  | { type: "search_collected"; totalResults: number }
  | { type: "filter_done"; accepted: number; rejected: number; acceptRate: number }
  | { type: "content_fetch_start"; total: number }
  | { type: "content_fetch_progress"; completed: number; total: number; url: string }
  | { type: "content_fetch_done"; fetched: number; failed: number }
  | { type: "analysis_done"; insights: number }
  | { type: "report_ready"; taskId: string }
  | { type: "error"; message: string }
  | { type: "cycle_start"; cycle: number; config: ResearchConfig }
  | { type: "cycle_complete"; cycle: number; totalSearches: number; totalInsights: number }
  | { type: "cycle_waiting"; cycle: number; nextCycleIn: number }
  | { type: "paused"; cycle: number }
  | { type: "resumed"; cycle: number }
  | { type: "config_updated"; config: ResearchConfig }
  | { type: "stopped"; cycle: number; reason: string }
  // ── 四阶段流水线新增事件 ──
  | { type: "search_phase_done"; totalResults: number; recommendedCount: number }
  | { type: "deep_dive_item_start"; itemId: string; title: string; index: number; total: number }
  | { type: "deep_dive_item_done"; itemId: string; title: string; summary: string; index: number; total: number }
  | { type: "deep_dive_phase_done"; totalItems: number }
  | { type: "report_generating" }
  // ── 定时循环研究事件 ──
  | { type: "schedule_cycle_start"; cycle: number; interval: ScheduleInterval }
  | { type: "schedule_cycle_done"; cycle: number; newInsights: number; updatedInsights: number }
  | { type: "schedule_next_run"; nextRunAt: string }
  // ── 搜索方向预览事件 ──
  | { type: "decompose_start" }
  | { type: "direction_ready"; dimensions: SearchDimension[] }
  | { type: "direction_confirmed"; dimensions: number; queries: number }
  | { type: "direction_regenerating" };

/** 引擎进度回调 */
export type OnProgressCallback = (event: ProgressEvent) => void;

// ─── Deep Dive / Product Design / Prototype 类型 ───

/** 深入研究任务 */
export interface DeepDiveTask {
  /** 深入研究 ID */
  id: string;
  /** 父研究 ID */
  parentResearchId: string;
  /** 触发源类型：关键发现或洞察卡片 */
  sourceType: "key-finding" | "insight";
  /** 触发深入研究的原始内容 */
  sourceFinding: {
    title: string;
    content: string;
    sources: string[];
    /** 洞察卡片特有：相关性评分 */
    relevanceScore?: number;
  };
  /** 研究主题（基于原始内容自动生成） */
  topic: string;
  /** 状态 */
  status: "running" | "completed" | "failed";
  /** 创建时间 */
  createdAt: string;
}

/** 产品设计方案 */
export interface ProductDesign {
  /** 方案 ID */
  id: string;
  /** 父研究 ID */
  parentResearchId: string;
  /** 方案来源类型 */
  sourceType: "research" | "deep-dive";
  /** 来源 ID（research ID 或 deep-dive ID） */
  sourceId: string;
  /** 方案名称 */
  name: string;
  /** 方案概述 */
  overview: string;
  /** 核心功能列表 */
  features: Array<{
    name: string;
    description: string;
    priority: "P0" | "P1" | "P2";
  }>;
  /** 用户流程 */
  userFlows: Array<{ name: string; steps: string[] }>;
  /** 关键交互说明 */
  interactions: Array<{ screen: string; description: string }>;
  /** 预期效果 */
  expectedOutcomes: string[];
  /** 状态 */
  status: "generating" | "completed" | "failed";
  /** 创建时间 */
  createdAt: string;
}

/** 可交互原型 */
export interface Prototype {
  /** 原型 ID */
  id: string;
  /** 父研究 ID */
  parentResearchId: string;
  /** 产品方案 ID */
  productDesignId: string;
  /** 原型 HTML 文件路径（相对于原型目录） */
  htmlPath: string;
  /** 状态 */
  status: "generating" | "completed" | "failed";
  /** 创建时间 */
  createdAt: string;
}

// ─── 信息流系统类型（Feed System） ───

/** RSS 订阅源 */
export interface RssFeed {
  /** 源名称 */
  name: string;
  /** 源 URL */
  url: string;
  /** 分类标签 */
  category: string;
}

/** 搜索策略配置 — 持久化在 research/feed/strategy.json */
export interface SearchStrategy {
  /** 角色名称，如 "微信支付产品经理" */
  roleName: string;
  /** 角色定位描述（详细的 Prompt 级描述） */
  roleDescription: string;
  /** 搜索维度列表 */
  dimensions: SearchDimension[];
  /** 启用的搜索渠道 */
  enabledSources: SearchSource[];
  /** RSS 订阅源列表 */
  rssFeeds: RssFeed[];
  /** 筛选配置 */
  filterConfig: FeedFilterConfig;
  /** 最后更新时间 */
  updatedAt: string;
  /** 创建时间 */
  createdAt: string;
}

/** 信息流筛选配置 */
export interface FeedFilterConfig {
  /** 最低相关性评分（0-10） */
  minRelevanceScore: number;
  /** 最低创新性评分（0-10） */
  minInnovationScore: number;
}

/** 实现难度等级 */
export type DifficultyLevel = "easy" | "medium" | "hard";

/** 用户标记状态 */
export type UserMark = "valuable" | "irrelevant" | null;

/** 信息流条目 — 扩展 SearchResultItem */
export interface FeedItem extends SearchResultItem {
  /** 创新性评分 0-10 */
  innovationScore: number;
  /** 微信支付产品方案联想 */
  productIdea?: string;
  /** PRD 标题建议 */
  prdTitle?: string;
  /** 实现难度 */
  difficulty?: DifficultyLevel;
  /** 用户标记状态 */
  userMark?: UserMark;
  /** 导入批次 ID */
  batchId: string;
  /** 导入时间 */
  importedAt: string;
}

/** 信息流查询参数 */
export interface FeedQueryParams {
  /** 页码（从 1 开始） */
  page?: number;
  /** 每页条数 */
  pageSize?: number;
  /** 排序字段 */
  sortBy?: "relevanceScore" | "innovationScore" | "importedAt";
  /** 排序方向 */
  sortOrder?: "asc" | "desc";
  /** 按维度筛选 */
  dimension?: string;
  /** 按来源筛选 */
  source?: string;
  /** 按用户标记筛选 */
  userMark?: UserMark;
  /** 关键词搜索 */
  keyword?: string;
  /** 按批次筛选 */
  batchId?: string;
}

/** 信息流分页响应 */
export interface FeedListResponse {
  items: FeedItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** 信息流导入结果 */
export interface FeedImportResult {
  /** 本次导入批次 ID */
  batchId: string;
  /** 导入条目数 */
  importedCount: number;
  /** 去重跳过数 */
  skippedCount: number;
  /** 导入时间 */
  importedAt: string;
}

/** 信息流统计 */
export interface FeedStats {
  /** 总条目数 */
  totalItems: number;
  /** 高价值条目数（relevance ≥ 8 或 innovation ≥ 8） */
  highValueCount: number;
  /** 标记为有价值的数量 */
  valuableCount: number;
  /** 标记为无关的数量 */
  irrelevantCount: number;
  /** 批次数量 */
  batchCount: number;
  /** 最近一次导入时间 */
  lastImportAt?: string;
}
