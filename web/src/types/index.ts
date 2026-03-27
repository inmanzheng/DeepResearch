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

export interface ResearchTask {
  id: string
  topic: string
  purpose?: string
  role?: string
  status: 'running' | 'completed' | 'failed' | 'paused' | 'stopped'
  createdAt: string
  totalSearches?: number
  totalSources?: number
  rounds?: number
  insightCount?: number
  cycleCount?: number
  config?: ResearchConfig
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
