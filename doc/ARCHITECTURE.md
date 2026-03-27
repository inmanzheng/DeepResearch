# 🏗️ DeepResearch 架构设计

> 本文档描述 DeepResearch 的整体系统架构、管道式数据流、模块职责划分和类型系统设计。

## 1. 系统架构图

```mermaid
graph TB
    subgraph Client["客户端"]
        CLI["CLI 入口<br/>src/cli.ts"]
        WebUI["Web UI<br/>React + Vite<br/>:5173"]
    end

    subgraph Server["API Server (Hono :3001)"]
        Routes["路由层<br/>research / deep-dive<br/>product-design / prototype"]
        Services["服务层<br/>research-service<br/>deep-dive-service<br/>product-design-service<br/>prototype-service"]
    end

    subgraph Core["核心管道 (Pipeline)"]
        SS["Source Strategy<br/>信息源策略引擎"]
        DC["Decomposer<br/>意图拆解器"]
        SR["Searcher<br/>多源搜索引擎"]
        FT["Filterer<br/>角色视角筛选"]
        AN["Analyzer<br/>分析引擎"]
        RP["Reporter<br/>报告生成器"]
    end

    subgraph Engine["研究引擎"]
        RS["ResearchSession<br/>持续研究循环控制器"]
    end

    subgraph External["外部依赖"]
        LLM["LLM API<br/>OpenAI / Anthropic"]
        OC["opencli-rs<br/>Rust CLI 搜索工具"]
    end

    subgraph Storage["文件存储"]
        FS["research/topics/<br/>{date}-{topic}/"]
    end

    CLI --> RS
    WebUI --> Routes
    Routes --> Services
    Services --> RS

    RS --> SS
    SS --> DC
    DC --> LLM
    DC --> SR
    SR --> OC
    SR --> FT
    FT --> LLM
    FT --> AN
    AN --> LLM
    AN --> RP
    RP --> LLM
    RP --> FS

    Services -->|SSE| WebUI
```

## 2. 管道数据流

DeepResearch 的核心是一个 **五级管道架构**，每个阶段的输出是下一阶段的输入：

```mermaid
flowchart LR
    A["🎯 用户输入<br/>topic + purpose + role"] --> B["📋 Source Strategy<br/>角色匹配 → 源推荐 + 维度"]
    B --> C["📐 Decomposer<br/>LLM 多维度拆解<br/>→ 15-30 个 SearchQuery"]
    C --> D["🔍 Searcher<br/>opencli-rs 并行搜索<br/>→ SearchResult[]"]
    D --> E["🎯 Filterer<br/>角色视角筛选<br/>→ accepted + rejected"]
    E --> F["🧠 Analyzer<br/>LLM 评分 + So What<br/>→ Insight[]"]
    F --> G["📝 Reporter<br/>LLM 报告合成<br/>→ ResearchReport"]
    G --> H["💾 文件输出<br/>report.md / insights.md<br/>search-log.md / raw-data.json"]

    F -->|newLeads| C
```

### 2.1 管道阶段详解

| 阶段 | 模块 | 输入 | 输出 | LLM 调用 |
|------|------|------|------|----------|
| 0 | Source Strategy | `ResearchRequest` | `StrategyResult` (推荐源 + 维度 + 风格) | ❌ |
| 1 | Decomposer | `ResearchRequest` + `StrategyResult` | `SearchDimension[]` (15-30 个查询) | ✅ |
| 2 | Searcher | `SearchQuery[]` | `SearchResult[]` (并行搜索结果) | ❌ |
| 3 | Filterer | `ResearchRequest` + `SearchResult[]` | `FilterResult` (accepted + rejected + stats) | ✅ |
| 4 | Analyzer | `ResearchRequest` + `SearchResult[]` | `Insight[]` (评分 ≥ 5 的洞察) | ✅ |
| 5 | Reporter | `ResearchRequest` + `SearchRound[]` | `ResearchReport` (结构化报告) | ✅ |

### 2.2 循环控制

`ResearchSession` 是管道的编排器，支持两种模式：

```mermaid
stateDiagram-v2
    [*] --> Running: run()
    Running --> RunOneCycle: cycle++
    RunOneCycle --> Decompose: Step 1
    Decompose --> Search: Step 2
    Search --> Filter: Step 3
    Filter --> Analyze: Step 4
    Analyze --> GenerateReport: all rounds done
    GenerateReport --> CheckInterval

    CheckInterval --> Waiting: cycleIntervalSeconds > 0
    CheckInterval --> [*]: cycleIntervalSeconds = 0 (单次模式)
    Waiting --> RunOneCycle: interval elapsed

    Running --> Paused: pause()
    Paused --> Running: resume()
    Running --> Stopped: stop()
    Paused --> Stopped: stop()
    Stopped --> [*]
```

## 3. 项目目录结构

```
DeepResearch/
├── src/                               # 后端源码
│   ├── cli.ts                         # CLI 入口（命令行参数解析）
│   ├── interactive.ts                 # CodeBuddy 交互模式接口
│   ├── search-runner.ts               # 独立搜索执行脚本
│   ├── core/                          # 核心模块
│   │   ├── types.ts                   # 全局类型定义（328 行，28+ 类型）
│   │   ├── engine.ts                  # ResearchSession 研究引擎（595 行）
│   │   └── decomposer.ts             # 意图拆解器 + LLM 调用（321 行）
│   ├── source-strategy/
│   │   └── index.ts                   # 信息源策略引擎（426 行，16 源 / 4 角色）
│   ├── searcher/
│   │   └── index.ts                   # opencli-rs 多源搜索（197 行）
│   ├── filterer/
│   │   └── index.ts                   # 角色视角信息筛选（250 行）
│   ├── analyzer/
│   │   └── index.ts                   # 相关性评分 + 洞察提取（109 行）
│   ├── reporter/
│   │   └── index.ts                   # 报告生成 + Markdown 渲染（305 行）
│   └── server/                        # HTTP API 服务层
│       ├── index.ts                   # Hono 服务入口（50 行）
│       ├── routes/                    # API 路由
│       │   ├── research.ts            # 研究任务路由（8 个端点）
│       │   ├── deep-dive.ts           # 深入研究路由（4 个端点）
│       │   ├── product-design.ts      # 产品设计路由（4 个端点）
│       │   └── prototype.ts           # 可交互原型路由（5 个端点）
│       └── services/                  # 业务服务
│           ├── research-service.ts    # 研究任务管理 + SSE
│           ├── deep-dive-service.ts   # 深入研究管理
│           ├── product-design-service.ts # 产品方案 LLM 生成
│           └── prototype-service.ts   # HTML 原型 LLM 生成
├── web/                               # 前端源码
│   └── src/
│       ├── App.tsx                    # 路由定义（3 条路由）
│       ├── pages/                     # 3 个页面组件
│       ├── components/                # 10 个业务组件 + 11 个 UI 组件
│       ├── hooks/                     # 5 个 Hooks
│       ├── types/                     # 前端类型定义
│       └── lib/                       # 工具函数
├── research/                          # 研究结果存储
│   └── topics/
│       └── {date}-{topic}/
│           ├── report.md              # 最终报告
│           ├── insights.md            # 洞察卡片
│           ├── search-log.md          # 搜索日志
│           ├── filter-log.md          # 筛选日志
│           ├── raw-data.json          # 原始数据
│           ├── deep-dives/            # 深入研究子目录
│           ├── product-designs/       # 产品设计方案子目录
│           └── prototypes/            # 可交互原型子目录
├── package.json                       # 后端依赖（hono）
├── CLAUDE.md                          # AI 项目配置
└── README.md                          # 项目说明
```

## 4. 模块职责总览

| 模块 | 文件 | 行数 | 核心职责 |
|------|------|------|----------|
| **Types** | `src/core/types.ts` | 328 | 全局类型定义（28+ interface/type） |
| **Source Strategy** | `src/source-strategy/index.ts` | 426 | 角色匹配 → 动态推荐信息源和拆解维度 |
| **Decomposer** | `src/core/decomposer.ts` | 321 | LLM 意图拆解 + JSON 解析 + 源别名标准化 |
| **Searcher** | `src/searcher/index.ts` | 197 | opencli-rs 并行搜索 + URL 去重 + fallback |
| **Filterer** | `src/filterer/index.ts` | 250 | LLM 角色视角筛选（批 15 条） + 保守容错 |
| **Analyzer** | `src/analyzer/index.ts` | 109 | LLM 评分 + So What + 关键事实 + 新线索 |
| **Reporter** | `src/reporter/index.ts` | 305 | LLM 报告合成 + Markdown 渲染 + 搜索日志 |
| **Engine** | `src/core/engine.ts` | 595 | ResearchSession 循环控制 + 暂停/恢复/停止 |
| **Server** | `src/server/` | ~1000 | Hono HTTP + SSE + 4 个 Service |

## 5. 类型系统概览

```mermaid
classDiagram
    class ResearchRequest {
        +topic: string
        +purpose?: string
        +role?: string
        +maxRounds?: number
        +maxQueriesPerRound?: number
        +language?: "zh" | "en"
    }

    class SearchDimension {
        +name: string
        +description: string
        +queries: SearchQuery[]
    }

    class SearchQuery {
        +keyword: string
        +source: SearchSource
        +lang?: string
        +dimension: string
    }

    class SearchResult {
        +query: SearchQuery
        +title: string
        +url: string
        +snippet: string
        +sourceName: string
        +searchedAt: string
    }

    class Insight {
        +source: SearchResult
        +relevanceScore: number
        +soWhat: string
        +keyFacts: string[]
        +newLeads: string[]
    }

    class SearchRound {
        +round: number
        +dimensions: SearchDimension[]
        +results: SearchResult[]
        +filteredResults?: SearchResult[]
        +rejectedResults?: RejectedItem[]
        +filterStats?: FilterStats
        +insights: Insight[]
        +newLeads: string[]
    }

    class ResearchReport {
        +request: ResearchRequest
        +rounds: SearchRound[]
        +executiveSummary: string
        +keyFindings: KeyFinding[]
        +competitorMatrix?: CompetitorEntry[]
        +trends: string[]
        +actionItems: string[]
    }

    ResearchRequest --> SearchDimension : decompose
    SearchDimension --> SearchQuery : contains
    SearchQuery --> SearchResult : search
    SearchResult --> Insight : analyze
    SearchRound --> SearchDimension : dimensions
    SearchRound --> SearchResult : results
    SearchRound --> Insight : insights
    ResearchReport --> SearchRound : rounds
    ResearchReport --> ResearchRequest : request
```

### 5.1 SearchSource 类型（17 种值）

```typescript
type SearchSource =
  // Public 模式（10 个）
  | "google_news" | "hackernews" | "arxiv" | "wikipedia"
  | "bloomberg" | "bbc"
  | "producthunt" | "techcrunch" | "36kr" | "github"
  // Browser 模式（6 个）
  | "reddit" | "twitter" | "zhihu" | "weibo" | "bilibili" | "xiaohongshu"
  // 兜底
  | "web_search";
```

### 5.2 ProgressEvent 类型（15 种事件）

| 事件类型 | 触发时机 | 关键字段 |
|----------|----------|----------|
| `round_start` | 开始新一轮搜索 | `round`, `totalRounds` |
| `decompose_done` | 意图拆解完成 | `dimensions`, `queries` |
| `search_progress` | 单个搜索完成 | `completed`, `total`, `keyword` |
| `search_collected` | 本轮搜索全部完成 | `totalResults` |
| `filter_done` | 角色筛选完成 | `accepted`, `rejected`, `acceptRate` |
| `analysis_done` | 分析完成 | `insights` |
| `report_ready` | 报告生成完成 | `taskId` |
| `error` | 出错 | `message` |
| `cycle_start` | 新循环开始 | `cycle`, `config` |
| `cycle_complete` | 循环完成 | `cycle`, `totalSearches`, `totalInsights` |
| `cycle_waiting` | 等待下一轮 | `cycle`, `nextCycleIn` |
| `paused` | 已暂停 | `cycle` |
| `resumed` | 已恢复 | `cycle` |
| `config_updated` | 配置更新 | `config` |
| `stopped` | 已停止 | `cycle`, `reason` |

### 5.3 扩展管道类型

| 类型 | 用途 | 状态值 |
|------|------|--------|
| `DeepDiveTask` | 二次聚焦研究 | `running` / `completed` / `failed` |
| `ProductDesign` | LLM 产品方案 | `generating` / `completed` / `failed` |
| `Prototype` | LLM HTML 原型 | `generating` / `completed` / `failed` |

## 6. 数据存储结构

所有研究数据以文件系统为存储，无数据库依赖：

```
research/topics/{date}-{topic}/
├── report.md              # Markdown 最终报告
├── insights.md            # 按评分排序的洞察卡片
├── search-log.md          # 搜索过程日志
├── filter-log.md          # 筛选日志（含舍弃原因）
├── raw-data.json          # ResearchReport JSON（结构化数据）
├── sources/               # 预留的来源文件目录
├── deep-dives/
│   └── {timestamp}-{slug}/
│       ├── meta.json      # DeepDiveTask 元数据
│       ├── report.md
│       ├── insights.md
│       └── raw-data.json
├── product-designs/
│   └── {timestamp}-{slug}/
│       ├── design.json    # ProductDesign 结构化数据
│       └── design.md      # Markdown 渲染版本
└── prototypes/
    └── proto-{timestamp}-{slug}/
        ├── meta.json      # Prototype 元数据
        └── index.html     # 单文件 HTML 可交互原型
```
