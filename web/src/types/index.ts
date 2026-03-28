/** 前端使用的类型定义（从后端 API 响应中提取） */

/** 研究运行配置 */
export interface ResearchConfig {
  maxRounds: number
  maxQueriesPerRound: number
  concurrency: number
  cycleIntervalSeconds: number
  purpose?: string
  role?: string
}

/** 定时循环研究的频率 */
export type ScheduleInterval = '30m' | '1d' | '3d' | '7d'

/** 定时循环研究配置 */
export interface ScheduleConfig {
  enabled: boolean
  interval: ScheduleInterval
  nextRunAt?: string
  lastRunAt?: string
  completedCycles: number
  paused: boolean
}

/** 研究任务阶段状态 */
export type ResearchStatus =
  | 'decomposing'
  | 'awaiting_direction'
  | 'searching'
  | 'awaiting_selection'
  | 'deep_diving'
  | 'reporting'
  | 'completed'
  | 'failed'
  // ── Prompt 模式（Web APP ↔ CodeBuddy）──
  | 'prompt_decompose_ready'
  | 'awaiting_decompose_result'
  | 'prompt_search_ready'
  | 'awaiting_search_result'
  | 'prompt_deepdive_ready'
  | 'awaiting_deepdive_result'
  | 'prompt_report_ready'
  | 'awaiting_report_result'

/** Prompt 阶段枚举 */
export type PromptStage =
  | 'decompose'
  | 'search'
  | 'deep_dive'
  | 'report'
  | 'feedback'

/** 统一的 Prompt 包装结构 */
export interface PromptPackage {
  skill: `deep-research-${PromptStage}`
  version: '1.0'
  context: {
    taskId: string
    topic: string
    purpose?: string
    role?: string
  }
  payload: Record<string, unknown>
}

/** 统一的结果包装结构 */
export interface ResultPackage {
  skill: `deep-research-${PromptStage}`
  version: '1.0'
  taskId: string
  success: boolean
  data: Record<string, unknown>
  error?: string
}

export interface ResearchTask {
  id: string
  topic: string
  purpose?: string
  role?: string
  status: ResearchStatus
  failedAt?: 'searching' | 'deep_diving' | 'reporting'
  failedReason?: string
  createdAt: string
  totalSearches?: number
  totalSources?: number
  rounds?: number
  insightCount?: number
  cycleCount?: number
  config?: ResearchConfig
  schedule?: ScheduleConfig
}

/** 供前端展示和选择的搜索结果条目 */
export interface SearchResultItem {
  id: string
  title: string
  url: string
  snippet: string
  sourceName: string
  searchedAt: string
  dimension: string
  relevanceScore: number
  recommended: boolean
  soWhat: string
  keyFacts: string[]
}

/** 用户选择提交 */
export interface UserSelection {
  selectedIds: string[]
  submittedAt: string
}

export interface KeyFinding {
  title: string
  content: string
  importance: number
  sources: string[]
}

export interface CompetitorEntry {
  name: string
  recentMoves: string[]
  threatLevel: 'high' | 'medium' | 'low'
  notes: string
}

export interface ResearchReport {
  request: {
    topic: string
    purpose?: string
    role?: string
  }
  rounds: Array<{
    round: number
    dimensions: Array<{ name: string; description: string; queries: Array<{ keyword: string; source: string }> }>
    results: Array<{ title: string; url: string; snippet: string; sourceName: string }>
    filteredResults?: Array<{ title: string; url: string; snippet: string; sourceName: string }>
    rejectedResults?: Array<{ result: { title: string; url: string; sourceName: string }; reason: string }>
    filterStats?: { totalInput: number; acceptedCount: number; rejectedCount: number; acceptRate: number }
    insights: Array<{
      source: { title: string; url: string; sourceName: string }
      relevanceScore: number
      soWhat: string
      keyFacts: string[]
      newLeads: string[]
    }>
    newLeads: string[]
  }>
  executiveSummary: string
  keyFindings: KeyFinding[]
  competitorMatrix?: CompetitorEntry[]
  trends: string[]
  risksAndOpportunities: { risks: string[]; opportunities: string[] }
  actionItems: string[]
  totalSearches: number
  totalSources: number
  generatedAt: string
}

export interface ResearchDetail {
  task: ResearchTask
  report?: ResearchReport
  reportMd?: string
  insightsMd?: string
  searchLogMd?: string
}

export interface ProgressEvent {
  type:
    | 'connected'
    | 'round_start'
    | 'decompose_done'
    | 'search_progress'
    | 'search_collected'
    | 'filter_done'
    | 'analysis_done'
    | 'report_ready'
    | 'error'
    | 'cycle_start'
    | 'cycle_complete'
    | 'cycle_waiting'
    | 'paused'
    | 'resumed'
    | 'config_updated'
    | 'stopped'
    // 四阶段流水线新增
    | 'search_phase_done'
    | 'deep_dive_item_start'
    | 'deep_dive_item_done'
    | 'deep_dive_phase_done'
    | 'report_generating'
    // 定时循环研究
    | 'schedule_cycle_start'
    | 'schedule_cycle_done'
    | 'schedule_next_run'
    // 搜索方向预览
    | 'decompose_start'
    | 'direction_ready'
    | 'direction_confirmed'
    | 'direction_regenerating'
  // Event-specific fields
  round?: number
  totalRounds?: number
  dimensions?: number
  queries?: number
  completed?: number
  total?: number
  keyword?: string
  totalResults?: number
  accepted?: number
  rejected?: number
  acceptRate?: number
  insights?: number
  taskId?: string
  message?: string
  cycle?: number
  config?: ResearchConfig
  totalSearches?: number
  totalInsights?: number
  nextCycleIn?: number
  reason?: string
  // 四阶段新增字段
  recommendedCount?: number
  itemId?: string
  title?: string
  summary?: string
  index?: number
  totalItems?: number
  // 定时循环字段
  newInsights?: number
  updatedInsights?: number
  nextRunAt?: string
  interval?: ScheduleInterval
}

// ─── Deep Dive / Product Design / Prototype 前端类型 ───

/** 深入研究任务 */
export interface DeepDiveTask {
  id: string
  parentResearchId: string
  sourceType: 'key-finding' | 'insight'
  sourceFinding: {
    title: string
    content: string
    sources: string[]
    relevanceScore?: number
  }
  topic: string
  status: 'running' | 'completed' | 'failed'
  createdAt: string
}

/** 深入研究详情（含报告数据） */
export interface DeepDiveDetail {
  task: DeepDiveTask
  report?: ResearchReport
  reportMd?: string
  insightsMd?: string
}

/** 产品设计方案 */
export interface ProductDesign {
  id: string
  parentResearchId: string
  sourceType: 'research' | 'deep-dive'
  sourceId: string
  name: string
  overview: string
  features: Array<{
    name: string
    description: string
    priority: 'P0' | 'P1' | 'P2'
  }>
  userFlows: Array<{ name: string; steps: string[] }>
  interactions: Array<{ screen: string; description: string }>
  expectedOutcomes: string[]
  status: 'generating' | 'completed' | 'failed'
  createdAt: string
}

/** 可交互原型 */
export interface Prototype {
  id: string
  parentResearchId: string
  productDesignId: string
  htmlPath: string
  status: 'generating' | 'completed' | 'failed'
  createdAt: string
}

// ─── 搜索方向 / 平台 类型 ───

/** 搜索来源 */
export type SearchSource =
  | 'google_news'
  | 'hackernews'
  | 'arxiv'
  | 'wikipedia'
  | 'bloomberg'
  | 'bbc'
  | 'reddit'
  | 'twitter'
  | 'zhihu'
  | 'weibo'
  | 'bilibili'
  | 'xiaohongshu'
  | 'producthunt'
  | 'techcrunch'
  | '36kr'
  | 'github'
  | 'web_search'

/** 搜索查询 */
export interface SearchQuery {
  keyword: string
  source: SearchSource
  lang?: string
  dimension: string
}

/** 搜索维度 */
export interface SearchDimension {
  name: string
  description: string
  queries: SearchQuery[]
}

/** 搜索平台元数据 */
export interface SourceMeta {
  id: SearchSource
  name: string
  bestFor: string
  contentType: 'product' | 'news' | 'tech' | 'academic' | 'community' | 'analysis' | 'general'
  langBias: 'en' | 'zh' | 'both'
}

// ─── 信息流系统类型（Feed System） ───

/** RSS 订阅源 */
export interface RssFeed {
  name: string
  url: string
  category: string
}

/** 信息流筛选配置 */
export interface FeedFilterConfig {
  minRelevanceScore: number
  minInnovationScore: number
}

/** 搜索策略配置 */
export interface SearchStrategy {
  roleName: string
  roleDescription: string
  dimensions: SearchDimension[]
  enabledSources: SearchSource[]
  rssFeeds: RssFeed[]
  filterConfig: FeedFilterConfig
  updatedAt: string
  createdAt: string
}

/** 实现难度等级 */
export type DifficultyLevel = 'easy' | 'medium' | 'hard'

/** 用户标记状态 */
export type UserMark = 'valuable' | 'irrelevant' | null

/** 信息流条目 */
export interface FeedItem extends SearchResultItem {
  innovationScore: number
  productIdea?: string
  prdTitle?: string
  difficulty?: DifficultyLevel
  userMark?: UserMark
  batchId: string
  importedAt: string
}

/** 信息流查询参数 */
export interface FeedQueryParams {
  page?: number
  pageSize?: number
  sortBy?: 'relevanceScore' | 'innovationScore' | 'importedAt'
  sortOrder?: 'asc' | 'desc'
  dimension?: string
  source?: string
  userMark?: UserMark
  keyword?: string
  batchId?: string
}

/** 信息流分页响应 */
export interface FeedListResponse {
  items: FeedItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/** 信息流导入结果 */
export interface FeedImportResult {
  batchId: string
  importedCount: number
  skippedCount: number
  importedAt: string
}

/** 信息流统计 */
export interface FeedStats {
  totalItems: number
  highValueCount: number
  valuableCount: number
  irrelevantCount: number
  batchCount: number
  lastImportAt?: string
}
