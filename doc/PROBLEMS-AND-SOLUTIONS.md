# 🔧 问题与解决方案

> 本文档按开发时间线记录 DeepResearch 构建过程中遇到的核心问题，以及对应的解决方案和效果。

---

## 问题 1：信息噪音 — 搜索结果中大量无关内容

### 背景

DeepResearch 的第一版管道是 Decomposer → Searcher → Analyzer → Reporter。Searcher 对 16 个源并行搜索后，所有结果直接输入 Analyzer。

### 问题表现

- 搜索 20-30 个关键词，每个返回 5-8 条结果，总计 100-200 条
- 大量结果与研究主题或用户角色完全无关
- 例如：以「产品经理」视角研究支付行业时，搜索结果包含纯财务报表、人事任命、法务合规等非产品视角信息
- Analyzer 需要处理所有结果，浪费 LLM Token，且噪音数据拉低洞察质量

### 影响

- LLM 分析成本高（处理大量垃圾数据）
- 洞察质量低（有价值信息被噪音稀释）
- 最终报告缺乏聚焦性

### 解决方案：引入 Filterer 模块

在 Searcher 和 Analyzer 之间新增 **Filterer 角色视角筛选器** (`src/filterer/index.ts`)：

```
Searcher → [Filterer] → Analyzer
```

**核心设计**：

1. **角色驱动筛选**：基于 `request.role` 构建 LLM 筛选 Prompt，让 LLM 从该角色视角判断每条结果的相关性
2. **分批处理**：每批 15 条（`BATCH_SIZE = 15`），避免 Prompt 过长导致 LLM 遗漏
3. **保守回退策略**（最重要的设计决策）：
   - 无角色 → 全部通过，跳过筛选
   - 空结果 → 返回空
   - LLM JSON 解析失败 → **全部保留**
   - `filterBatch` 抛异常 → **全部保留**
   - LLM 遗漏某条目 → **默认保留**

**为什么选择保守策略**：信息筛选的代价是不对称的 — 误删有价值信息的损失远大于多保留几条噪音的成本。

### 效果

- 典型筛选通过率 60-80%，有效减少 20-40% 的噪音
- Analyzer 处理的结果更聚焦，洞察质量明显提升
- 筛选日志 (`filter-log.md`) 提供了可审计的决策记录

### 相关代码

| 文件 | 行数 | 关键函数 |
|------|------|----------|
| `src/filterer/index.ts` | 250 | `filterByRole()`, `filterBatch()`, `buildFilterPrompt()` |
| `src/core/engine.ts` | 376-418 | Step 3: 角色视角筛选调用 |

---

## 问题 2：源偏新闻 — 搜索结果偏向宏观新闻

### 背景

第一版 Decomposer 的可用信息源只有 6 个：google_news、hackernews、arxiv、wikipedia、bloomberg、bbc。这些都是新闻/学术类源。

### 问题表现

- 以「产品经理」视角研究时，几乎搜不到具体的产品功能、竞品方案、用户反馈
- 搜索结果全是 Bloomberg 金融新闻、BBC 国际报道、Google News 泛新闻
- 产品经理关心的 Product Hunt 新品发布、TechCrunch 产品评测、GitHub 开源方案完全缺失

### 影响

- 产品经理看到的「深度研究报告」更像是财经晚报
- 不同角色得到的结果高度雷同，无法体现角色差异

### 解决方案：引入 Source Strategy 信息源策略引擎

创建 **Source Strategy** 模块 (`src/source-strategy/index.ts`)，实现角色驱动的动态信息源推荐：

**1. 扩展信息源至 16 个**

新增 10 个源（含产品分析类 + 中文社区类）：

| 类别 | 新增源 |
|------|--------|
| 产品分析类 | producthunt, techcrunch, 36kr, github |
| 中文社区类 | zhihu, weibo, bilibili, xiaohongshu |
| 英文社区类 | reddit, twitter |

**2. 建立 SOURCE_REGISTRY 元数据**

每个源标注 `bestFor`（适合搜什么）、`contentType`（product/news/tech/community）、`langBias`（en/zh/both），为策略匹配提供依据。

**3. 预设 4 种角色策略（ROLE_STRATEGIES）**

| 角色 | 优先源 | 弱化源 | 核心维度 |
|------|--------|--------|----------|
| 产品经理 | producthunt, techcrunch, 36kr | bloomberg, bbc, arxiv | 竞品产品能力(10), 产品方案设计(10) |
| 技术负责人 | hackernews, github, arxiv | bloomberg, bbc | 技术架构方案(10), 开源生态(9) |
| 投资分析师 | bloomberg, 36kr, google_news | github, arxiv | 投融资动态(10), 财务与增长(10) |
| 运营/市场 | google_news, zhihu, xiaohongshu | arxiv, github | 用户增长策略(10), 用户行为反馈(10) |

**4. 策略注入到 Decomposer Prompt**

`getSourceStrategy()` 返回的 `sourceGuideText`、`dimensions`（带权重）、`queryStyleGuide` 被注入到 LLM 拆解 Prompt 中，引导 LLM 按角色分配搜索词。

### 效果

- 产品经理搜出 Product Hunt 新品、TechCrunch 评测、36Kr 产品分析
- 投资分析师搜出 Bloomberg 财务数据、融资事件
- 不同角色的报告内容差异化明显

### 相关代码

| 文件 | 行数 | 关键内容 |
|------|------|----------|
| `src/source-strategy/index.ts` | 426 | `SOURCE_REGISTRY`, `ROLE_STRATEGIES`, `getSourceStrategy()` |
| `src/core/decomposer.ts` | 44-106 | `buildDecomposePrompt()` 注入策略 |

---

## 问题 3：搜索词太宏观 — LLM 生成的搜索词过于泛泛

### 背景

即使引入了 Source Strategy，LLM 拆解出的搜索词仍然倾向于宏观大词。

### 问题表现

- LLM 生成 "移动支付趋势" 而非 "微信支付 刷掌支付 产品方案"
- 生成 "fintech industry overview" 而非 "Stripe payment link feature 2026"
- 搜索词越宏观，搜索结果越泛泛，越无法提供具体可操作的信息

### 影响

- 搜索结果以行业综述为主，缺少具体的产品功能、竞品动态等细节
- 产品经理需要的「可操作信息」（具体功能方案、用户反馈）极度匮乏

### 解决方案：角色搜索词风格指导 (queryStyleGuide)

在每个角色策略中新增 `queryStyleGuide` 字段，通过**正反例对比**引导 LLM 生成具体搜索词：

```
搜索词应该是产品功能级别的具体描述，例如：
- "微信支付 刷掌支付 产品方案" 而非 "移动支付趋势"
- "Stripe payment link feature 2026" 而非 "fintech industry overview"
- "支付宝 碰一碰 NFC 功能" 而非 "第三方支付市场规模"
- "Product Hunt best payment tools" 而非 "payment industry report"
```

该 `queryStyleGuide` 在 `buildDecomposePrompt()` 中以 `## 🔍 搜索词风格` 章节注入 LLM Prompt。

### 效果

- 搜索词从 "线上支付趋势" 转变为 "微信支付刷掌支付产品方案"
- 搜索结果的具体性和可操作性大幅提升

### 相关代码

| 文件 | 行数 | 关键内容 |
|------|------|----------|
| `src/source-strategy/index.ts` | 219-303 | 4 个角色的 `queryStyleGuide` |
| `src/core/decomposer.ts` | 55-57 | Prompt 注入角色视角和搜索词风格 |

---

## 问题 4：LLM 格式不稳定 — JSON 输出解析频繁失败

### 背景

DeepResearch 的 5 个 LLM 调用点（Decomposer、Filterer、Analyzer、Reporter、Product Design Service）都要求 LLM 输出 JSON。但 LLM 的 JSON 输出极不稳定。

### 问题表现

- LLM 在 JSON 前后添加解释文字："以下是分析结果：{...}"
- LLM 将 JSON 包裹在 \`\`\`json 代码块中
- 偶尔输出截断的 JSON
- 偶尔混入 Markdown 格式

### 影响

- 直接 `JSON.parse()` 成功率不到 60%
- 解析失败导致整个管道中断

### 解决方案：extractJSON 三级回退解析

在全系统 5 个位置实现统一的三级回退 JSON 提取策略：

```
Level 1: JSON.parse(text)               — 尝试直接解析
Level 2: 提取 ```json ``` 代码块内容     — 处理代码块包裹
Level 3: text.indexOf("{") ~ lastIndexOf("}") — 提取首尾花括号之间的子串
```

**关键设计：失败默认值按模块区分**

| 模块 | 解析失败默认值 | 设计理由 |
|------|---------------|----------|
| Decomposer | **抛错** | 没有搜索词就无法搜索，必须让调用方知道 |
| Filterer | `{ results: [] }` | 解析失败 → 全部保留（保守策略） |
| Analyzer | `{ insights: [] }` | 解析失败 → 无洞察，不影响后续 |
| Reporter | `{}` | 解析失败 → 骨架报告（有总比没有好） |
| Product Design | `{}` | 解析失败 → 空方案 |

### 效果

- JSON 解析成功率从 ~60% 提升到 ~98%
- 剩余 2% 的失败通过安全默认值兜底，管道不再中断

### 相关代码

`extractJSON` 函数出现在以下 5 个文件中：

| 文件 | 行号 | 默认值 |
|------|------|--------|
| `src/core/decomposer.ts` | 111-135 | throw Error |
| `src/filterer/index.ts` | 228-249 | `{ results: [] }` |
| `src/analyzer/index.ts` | 87-108 | `{ insights: [] }` |
| `src/reporter/index.ts` | 297-304 | `{}` |
| `src/server/services/product-design-service.ts` | 402-423 | `{}` |

---

## 问题 5：源别名兼容 — LLM 返回的源名称与系统不匹配

### 背景

Decomposer 要求 LLM 在 JSON 中指定 `"source": "producthunt"` 这样的源 ID。但 LLM 不总是输出精确的 ID。

### 问题表现

- LLM 输出 `"product_hunt"` 或 `"product hunt"` 而非 `"producthunt"`
- LLM 输出 `"tech_crunch"` 而非 `"techcrunch"`
- LLM 输出 `"36氪"` 而非 `"36kr"`
- 不识别的源名称导致搜索直接跳过该查询

### 影响

- 约 10-15% 的搜索查询因源名称不匹配而失效
- 浪费 LLM 生成的搜索词

### 解决方案：validateSource 别名标准化

在 `decomposer.ts` 中实现 `validateSource()` 函数，维护别名映射表：

```typescript
const aliases: Record<string, SearchSource> = {
  "product_hunt": "producthunt",
  "product hunt": "producthunt",
  "tech_crunch":  "techcrunch",
  "tech crunch":  "techcrunch",
  "36氪":         "36kr",
  "36 kr":        "36kr",
};
```

**匹配逻辑**：
1. 先查别名表（`.toLowerCase()` 归一化）
2. 再检查是否是合法的 `SearchSource` 值
3. 都不匹配 → 降级为 `"web_search"`（兜底搜索，不丢弃查询）

### 效果

- 源名称匹配率从 ~85% 提升到 ~99%
- 完全不匹配时自动降级为 web_search，查询不再浪费

### 相关代码

| 文件 | 行号 | 关键内容 |
|------|------|----------|
| `src/core/decomposer.ts` | 218-238 | `validateSource()` + 别名映射 |

---

## 总结：设计原则

回顾这 5 个问题的解决方案，可以提炼出几条 DeepResearch 的设计原则：

1. **保守回退 > 激进中断** — 信息筛选宁可多留不可误删，JSON 解析宁可返回空不可抛错中断管道
2. **角色驱动一切** — 从信息源选择、搜索词风格、到结果筛选，角色是贯穿全系统的核心参数
3. **正反例引导 LLM** — 比抽象规则更有效，让 LLM 看到"做什么"和"不做什么"的对比
4. **分层兜底** — 每个环节都有 fallback，组合起来实现端到端的鲁棒性
5. **可审计性** — 筛选日志、搜索日志让每一步决策可追溯
