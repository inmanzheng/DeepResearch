# 🧩 模块设计文档

> 本文档详细描述 DeepResearch 8 个核心模块的设计决策、接口契约、关键实现和设计权衡。

---

## 1. Source Strategy — 信息源策略引擎

**文件**: `src/source-strategy/index.ts` (426 行)

### 职责

根据用户角色和研究目的，**在搜索前**动态推荐信息源、拆解维度和搜索词风格。这是一个纯规则引擎（不调用 LLM）。

### 接口契约

```typescript
// 输入
function getSourceStrategy(request: ResearchRequest): StrategyResult

// 输出
interface StrategyResult {
  matchedRole: string | null;           // 匹配到的角色名称
  recommendedSources: SourceMeta[];     // 按优先级排序的推荐源
  dimensions: DimensionGuide[];         // 角色推荐的拆解维度（带权重 1-10）
  focusDescription: string;             // 角色关注焦点描述
  queryStyleGuide: string;              // 搜索词风格指导（正反例）
  sourceGuideText: string;              // 注入 Decomposer Prompt 的源描述文本
}
```

### 关键设计

**角色匹配算法**：关键词包含匹配（`role.includes(keyword.toLowerCase())`），遍历 4 个预置角色策略，首个匹配即返回。

**推荐源构建顺序**：
1. 先加 `preferredSources`（优先源，按配置顺序）
2. 再加 `SOURCE_REGISTRY` 中不在 `preferredSources` 也不在 `deprioritizedSources` 中的源
3. `deprioritizedSources`（弱化源）完全排除在推荐列表外

**默认策略**：未匹配到角色时返回 `getDefaultStrategy()`，包含 6 个通用维度、全部 16 个源。

### 设计权衡

- **为什么不用 LLM 做策略匹配？** 策略匹配是确定性逻辑，不需要 LLM 的推理能力，且规则引擎延迟为 0、成本为 0
- **为什么只有 4 个预置角色？** 覆盖最常见的研究视角，未匹配时有通用策略兜底。新增角色只需在 `ROLE_STRATEGIES` 数组中追加

---

## 2. Decomposer — 意图拆解器

**文件**: `src/core/decomposer.ts` (321 行)

### 职责

把用户的模糊研究主题拆解为多维度、多角度的具体搜索查询。**搜索质量 90% 取决于这一步。**

### 接口契约

```typescript
// 首次拆解
export async function decompose(request: ResearchRequest): Promise<SearchDimension[]>

// 追踪拆解（基于新线索）
export async function decomposeFollowUp(
  request: ResearchRequest,
  leads: string[],
  previousQueries: string[]
): Promise<SearchDimension[]>

// 通用 LLM 调用（被其他模块复用）
export async function callLLM(prompt: string): Promise<string>
```

### 关键设计

**Prompt 动态注入**：`buildDecomposePrompt()` 将 Source Strategy 的输出注入 LLM Prompt：
- 维度按权重降序排列
- 角色视角描述 + 搜索词风格指导
- 推荐源列表（含 bestFor 说明）
- 要求生成 15-30 个搜索查询

**LLM API 双协议支持**：`callLLMAPI()` 根据 API key 和 base URL 自动选择 OpenAI 或 Anthropic 协议：
- `key.startsWith("sk-ant-")` 或 `base.includes("anthropic")` → Anthropic Messages API
- 其他 → OpenAI Chat Completions API
- 参数：`max_tokens: 4096`，OpenAI 额外 `temperature: 0.7`

**文件回退**：无 API key 时写 `/tmp/deep-research/prompt.md`，支持 CodeBuddy 交互模式

**extractJSON 三级回退**：直接解析 → 代码块提取 → 首尾花括号提取（失败时 throw，因为没有搜索词管道无法继续）

**validateSource 别名映射**：`product_hunt` → `producthunt`、`36氪` → `36kr` 等，未知源降级为 `web_search`

### 设计权衡

- **为什么 extractJSON 在 Decomposer 中选择抛错？** 与其他模块不同，没有搜索维度就无法执行搜索，强制让上层处理错误比返回空更合理
- **为什么 temperature = 0.7？** 平衡搜索词的多样性和准确性，太低会生成重复词，太高会偏离主题

---

## 3. Searcher — 多源搜索引擎

**文件**: `src/searcher/index.ts` (197 行)

### 职责

通过 `opencli-rs` 执行多源并行搜索，统一搜索结果格式。

### 接口契约

```typescript
export async function searchAll(
  queries: SearchQuery[],
  concurrency?: number,        // 默认 5
  onProgress?: (completed: number, total: number, keyword: string) => void
): Promise<SearchResult[]>
```

### 关键设计

**SOURCE_COMMANDS 映射表**：16 个源到 opencli-rs 命令的映射，区分 Public/Browser 模式和语言支持。

**分批并发**：按 `concurrency`（默认 5）分批执行 `Promise.all`，单个查询失败不中断批次。

**每查询限制**：`limit = 8`，每个查询最多返回 8 条结果。

**URL 去重**：最终通过 `Set<url>` 去重。

**三层 Fallback 链**：

```
executeQuery(query)
  ├── SOURCE_COMMANDS[source] 存在
  │   ├── execOpencli(site, command, keyword)
  │   │   ├── 成功 → 返回结果
  │   │   └── 失败（Browser 模式不可用）→ webSearchFallback
  │   └── Public 模式结果为空 → 不 fallback（可能就是没结果）
  └── SOURCE_COMMANDS[source] 不存在（web_search）
      └── webSearchFallback(keyword, lang)
          ├── google news (limit=5, 支持 lang)
          │   ├── 有结果 → 返回
          │   └── 无结果 → hackernews (limit=5)
          └── hackernews 结果
```

**normalizeResult 字段映射**：不同源的 JSON 字段名不同，统一映射为 `SearchResult`：
- title: `raw.title || raw.name || raw.headline || "无标题"`
- url: `raw.url || raw.link || raw.href || ""`
- snippet: `raw.snippet || raw.description || raw.summary || raw.content || ""`

### 设计权衡

- **为什么 Public 模式结果为空不 fallback？** Public 模式的"无结果"是真的无结果（源可用但没搜到）；Browser 模式的"无结果"通常是 Chrome 未启动
- **为什么默认并发 5？** opencli-rs 底层有 HTTP 请求，并发太高会触发限速

---

## 4. Filterer — 角色视角信息筛选器

**文件**: `src/filterer/index.ts` (250 行)

### 职责

基于用户角色筛选搜索结果，舍弃与角色关注范围无关的信息，记录舍弃原因。

### 接口契约

```typescript
export async function filterByRole(
  request: ResearchRequest,
  results: SearchResult[]
): Promise<FilterResult>

interface FilterResult {
  accepted: SearchResult[];
  rejected: RejectedItem[];    // { result, reason }
  stats: FilterStats;          // { totalInput, acceptedCount, rejectedCount, acceptRate }
}
```

### 关键设计

**分批处理**：`BATCH_SIZE = 15`，避免单次 Prompt 过长导致 LLM 漏判。

**保守回退策略**（核心原则）：

| 场景 | 行为 |
|------|------|
| `request.role` 未设置 | 全部通过，跳过筛选 |
| `results.length === 0` | 返回空结果 |
| LLM JSON 解析失败 | **全部保留** |
| `filterBatch` 抛异常 | **全部保留** |
| LLM 遗漏某条目 | **默认保留** |

**遗漏检测**：通过 `Set(parsed.results.map(r => r.index - 1))` 跟踪已处理的条目，未出现在集合中的自动保留。

### 设计权衡

- **为什么是 15 条一批而非全部？** 实测当 Prompt 超过 ~30 条结果时，LLM 对后半部分的判断质量明显下降
- **为什么遗漏默认保留而非默认舍弃？** 宁可多保留几条噪音，也不丢失可能有价值的信息

---

## 5. Analyzer — 分析引擎

**文件**: `src/analyzer/index.ts` (109 行)

### 职责

对搜索结果进行 LLM 分析，提取 relevanceScore、So What、关键事实和新线索。

### 接口契约

```typescript
export async function analyzeResults(
  request: ResearchRequest,
  results: SearchResult[]
): Promise<Insight[]>
```

### 关键设计

**评分过滤阈值**：`relevanceScore >= 5`（0-10 分制），低于 5 分的洞察被丢弃。

**Prompt 输出格式**：要求 LLM 输出 `{ insights: [{ sourceIndex, relevanceScore, soWhat, keyFacts, newLeads }] }`。

**安全默认值**：
- `extractJSON` 失败 → `{ insights: [] }`
- `analyzeResults` 异常 → 空数组 `[]`

**新线索驱动迭代**：`newLeads` 字段会传递给下一轮 `decomposeFollowUp()`，驱动追踪搜索。

### 设计权衡

- **为什么 5 分阈值？** 0-4 分的结果通常只是擦边相关，对决策没有实际价值。5 分是"有信息量但不突出"的分界线
- **为什么 109 行？** Analyzer 是管道中最简单的模块，复杂性全在 Prompt 设计中而非代码逻辑中

---

## 6. Reporter — 报告生成器

**文件**: `src/reporter/index.ts` (305 行)

### 职责

将所有轮次的搜索结果和洞察合成为结构化的研究报告，并渲染为 Markdown。

### 接口契约

```typescript
export async function generateReport(
  request: ResearchRequest,
  rounds: SearchRound[]
): Promise<ResearchReport>

export function renderMarkdown(report: ResearchReport): string

export function renderSearchLog(rounds: SearchRound[]): string
```

### 关键设计

**Top 20 洞察输入**：从所有轮次提取洞察，按 relevanceScore 降序取 Top 20 作为 LLM 报告生成的输入。

**报告结构**：
- `executiveSummary` — 一段话的执行摘要
- `keyFindings` — 关键发现（按 importance 1-5 排序）
- `competitorMatrix` — 竞品矩阵（如适用）
- `trends` — 趋势分析
- `risksAndOpportunities` — 风险与机会
- `actionItems` — 行动建议

**失败骨架报告**：LLM 调用失败时返回最小化的报告结构：
```typescript
{ executiveSummary: "报告生成失败: " + e.message, keyFindings: [], ... }
```

**Markdown 渲染**：`renderMarkdown()` 生成完整的报告 Markdown，包含：
- 报告头（主题、目的、角色、生成时间、统计）
- 关键发现（⭐ 标记重要性）
- 竞品矩阵（🔴🟡🟢 标记威胁等级）
- 趋势分析、风险与机会、行动建议
- 搜索过程（每轮维度查询表、筛选统计、Top 5 洞察）
- 所有来源（按 sourceName 分组的链接列表）

### 设计权衡

- **为什么只取 Top 20 洞察？** LLM 上下文有限，全部洞察可能超过 Token 限制；Top 20 已涵盖最有价值的信息
- **`totalSources` 为什么用 URL 去重？** 同一个 URL 可能被不同搜索词命中多次，去重后的数量才是真实来源数

---

## 7. Engine — 研究引擎编排器

**文件**: `src/core/engine.ts` (595 行)

### 职责

`ResearchSession` 类编排完整的管道流程，支持持续循环研究、暂停/恢复/停止/配置热更新。

### 接口契约

```typescript
export class ResearchSession {
  constructor(request, config, outputDir, opts?)

  // 生命周期
  async run(): Promise<ResearchReport>
  updateConfig(partial: Partial<ResearchConfig>): void
  pause(): void
  resume(): void
  stop(reason?: string): void

  // 状态
  get cycleCount(): number
  get currentConfig(): ResearchConfig
  get isPaused(): boolean
  get isStopped(): boolean
}

// 兼容旧接口
export async function runResearch(request, opts?): Promise<ResearchReport>
```

### 关键设计

**run() 主循环**：
```
while (!stopped):
  _checkPaused()                 // 暂停则阻塞
  cycleCount++
  _runOneCycle()                 // 执行完整搜索-分析循环
  generateReport + _saveReport   // 每轮都生成报告
  if cycleIntervalSeconds <= 0: break  // 单次模式
  _wait(interval)                // 可中断等待
最终: generateReport + _saveReport
```

**_runOneCycle() 内部流程**：
```
for round = 1..maxRounds:
  Step 1: decompose / decomposeFollowUp
  Step 2: searchAll (并行，带进度条)
  Step 2.5: 记录已搜索关键词
  Step 3: filterByRole (有角色时)
  Step 4: analyzeResults
  提取 newLeads → 无新线索则 break
```

**暂停/恢复机制**：
- `_checkPaused()` 通过 `Promise` + `_pauseResolve` 实现阻塞等待
- `resume()` 调用 `_pauseResolve()` 唤醒
- `pause()` 清除 `_waitTimer`（中断循环等待）

**配置热更新**：
- `updateConfig()` 直接 `Object.assign(this.config, partial)`
- 同步 `purpose/role` 到 `request`（影响后续轮次的 Decomposer 和 Filterer）
- 触发 `config_updated` 事件

**_saveReport() 输出 5 个文件**：
1. `report.md` — 主报告
2. `search-log.md` — 搜索日志
3. `raw-data.json` — JSON 结构化数据
4. `insights.md` — 洞察卡片
5. `filter-log.md` — 筛选日志（仅当有 filterStats 时）

### 设计权衡

- **为什么每轮都保存报告？** 持续循环模式下用户随时可能查看中间结果
- **为什么 `runResearch` 还保留？** 兼容 CLI 接口，内部实现是 `cycleIntervalSeconds=0` 的 ResearchSession

---

## 8. Server — HTTP API 服务层

**文件**: `src/server/` (~1000 行)

### 职责

提供 REST API + SSE 实时进度推送，管理研究任务的完整生命周期。

### 模块组成

| 文件 | 行数 | 职责 |
|------|------|------|
| `index.ts` | 50 | Hono 应用入口、中间件、路由挂载 |
| `routes/research.ts` | 227 | 研究任务 CRUD + 生命周期控制 (8 端点) |
| `routes/deep-dive.ts` | 99 | 深入研究 (4 端点) |
| `routes/product-design.ts` | 104 | 产品设计方案 (4 端点) |
| `routes/prototype.ts` | 120 | 可交互原型 (5 端点) |
| `services/research-service.ts` | 331 | 研究任务管理 + SSE |
| `services/deep-dive-service.ts` | 345 | 深入研究管理 |
| `services/product-design-service.ts` | 424 | 产品方案 LLM 生成 |
| `services/prototype-service.ts` | 370 | HTML 原型 LLM 生成 |

### 关键设计模式

**1. 异步任务 + SSE 推送**

所有 POST 创建端点采用相同模式：
```
POST → 创建任务 → 注册到 Map → 异步执行 → 返回 201
                                  ↓
                          onProgress → emitEvent → SSE subscribers
```

**2. SSE 订阅发布**

所有 4 个 Service 使用相同的 `Map<string, Set<callback>>` + `addXxxSubscriber` + `emitXxxEvent` 模式：
```typescript
const subscribers = new Map<string, Set<(event: string) => void>>();

function addSubscriber(key, callback): () => void {
  // 添加到 Set，返回取消函数
}

function emitEvent(key, event): void {
  // 遍历 Set 广播
}
```

**3. 文件系统即数据库**

- 无数据库依赖，所有数据存储在 `research/topics/` 目录
- 任务列表 = 扫描目录 + 合并运行中任务 Map
- 任务详情 = 读取 `raw-data.json` + 合并运行时状态

**4. CORS 配置**

```typescript
cors({
  origin: ["http://localhost:5173", "http://localhost:3000"],
  allowMethods: ["GET", "POST", "PUT", "DELETE"],
})
```

### 设计权衡

- **为什么用 Map 而非数据库管理运行中任务？** 项目定位是单机工具，Map 足够，且启动速度快
- **为什么 4 个路由都挂载在 `/api/researches` 下？** 语义上 deep-dive、product-design、prototype 都是 research 的子资源

### 已知问题

`routes/prototype.ts` 中 import 的函数名 (`getPrototypeHTML`, `addPrototypeSubscriber`) 与 service 中实际导出的函数名 (`getPrototypeHtmlPath`, `addProtoSubscriber`) 不一致。建议统一命名。
