/**
 * DeepResearch 核心类型定义
 */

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

// ─── Web API 类型 ───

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
  status: "running" | "completed" | "failed" | "paused" | "stopped";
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
  | { type: "analysis_done"; insights: number }
  | { type: "report_ready"; taskId: string }
  | { type: "error"; message: string }
  | { type: "cycle_start"; cycle: number; config: ResearchConfig }
  | { type: "cycle_complete"; cycle: number; totalSearches: number; totalInsights: number }
  | { type: "cycle_waiting"; cycle: number; nextCycleIn: number }
  | { type: "paused"; cycle: number }
  | { type: "resumed"; cycle: number }
  | { type: "config_updated"; config: ResearchConfig }
  | { type: "stopped"; cycle: number; reason: string };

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
