# 🌐 信息源体系

> 本文档详细描述 DeepResearch 的 16 个搜索信息源、4 种角色策略映射和源选择算法。

---

## 1. 信息源总览

DeepResearch 通过 [opencli-rs](https://github.com/nashsu/opencli-rs) 支持 16 个搜索信息源，分为 Public 模式（10 个）和 Browser 模式（6 个）。

### 1.1 Public 模式源（无需浏览器）

| ID | 名称 | 内容类型 | 语言偏好 | opencli 命令 | 适用场景 |
|----|------|----------|----------|-------------|----------|
| `google_news` | Google News | news | both | `google news` | 实时新闻、行业大事件、公司公告、市场动态 |
| `hackernews` | Hacker News | tech | en | `hackernews search` | 科技产品讨论、技术方案评价、行业深度讨论 |
| `arxiv` | arXiv | academic | en | `arxiv search` | 学术论文、前沿技术研究、算法方案 |
| `wikipedia` | Wikipedia | general | both | `wikipedia search` | 概念解释、背景知识、行业术语、历史沿革 |
| `bloomberg` | Bloomberg | news | en | `bloomberg news` | 金融分析、企业财报、投融资事件、宏观经济 |
| `bbc` | BBC News | news | en | `bbc news` | 国际新闻、政策解读、全球市场动态 |
| `producthunt` | Product Hunt | product | en | `producthunt search` | 新产品发布、产品能力对比、产品设计理念 |
| `techcrunch` | TechCrunch | product | en | `techcrunch search` | 产品深度评测、功能分析、产品策略解读 |
| `36kr` | 36氪 | analysis | zh | `36kr search` | 国内产品分析、商业模式拆解、产品策略报道 |
| `github` | GitHub | tech | en | `github search` | 开源产品方案、技术实现方案、SDK/API 能力对比 |

### 1.2 Browser 模式源（需要 Chrome 浏览器）

| ID | 名称 | 内容类型 | 语言偏好 | opencli 命令 | 适用场景 |
|----|------|----------|----------|-------------|----------|
| `reddit` | Reddit | community | en | `reddit search` | 用户真实反馈、产品体验讨论、社区口碑 |
| `twitter` | Twitter/X | community | en | `twitter search` | 实时讨论、KOL 观点、产品发布反响 |
| `zhihu` | 知乎 | community | zh | `zhihu search` | 深度分析、专业问答、产品方案对比讨论 |
| `weibo` | 微博 | community | zh | `weibo search` | 中文实时热点、用户舆情、产品吐槽 |
| `bilibili` | B 站 | community | zh | `bilibili search` | 产品评测视频、技术教程、深度分析 |
| `xiaohongshu` | 小红书 | community | zh | `xiaohongshu search` | 用户体验分享、产品使用心得、C 端反馈 |

### 1.3 兜底源

| ID | 说明 |
|----|------|
| `web_search` | 通用兜底。当源 ID 不在 SOURCE_COMMANDS 中时自动使用 |

---

## 2. 搜索执行细节

### 2.1 opencli-rs 调用方式

```bash
${OPENCLI_PATH} ${site} ${command} "${keyword}" --limit 8 --format json [--lang ${lang}]
```

- **每查询限制**: `limit = 8`
- **语言支持**: 仅 `google_news` 支持 `--lang` 参数
- **并发数**: 默认 5（可通过 config 调整）

### 2.2 Fallback 机制

```
查询 source=reddit（Browser 模式）
  ├── Chrome 已启动 → 正常搜索
  └── Chrome 未启动（结果为空）→ webSearchFallback
      ├── google news (limit=5, 支持 lang)
      │   ├── 有结果 → 返回
      │   └── 无结果
      │       └── hackernews (limit=5)
      └── hackernews 结果

查询 source=bloomberg（Public 模式）
  ├── 有结果 → 返回
  └── 无结果 → 不 fallback（真的没搜到）

查询 source=web_search（未知源）
  └── 直接 → webSearchFallback
```

**设计原则**: Browser 模式的"无结果"可能是 Chrome 未启动导致的假阴性，所以回退搜索；Public 模式的"无结果"是真阴性。

### 2.3 结果字段标准化

不同源的 JSON 字段名不同，Searcher 统一映射为 `SearchResult`：

| 目标字段 | 映射优先级 |
|----------|-----------|
| `title` | `raw.title` → `raw.name` → `raw.headline` → `"无标题"` |
| `url` | `raw.url` → `raw.link` → `raw.href` → `""` |
| `snippet` | `raw.snippet` → `raw.description` → `raw.summary` → `raw.content` → `""` |
| `author` | `raw.author` → `raw.source` → `raw.by` |
| `score` | `raw.score` → `raw.points` → `raw.relevance` |

---

## 3. 角色策略映射

Source Strategy 引擎根据用户角色动态调整信息源权重和搜索策略。

### 3.1 产品经理 (PM)

**匹配关键词**: `产品经理`, `产品`, `PM`, `product manager`, `product`

**优先信息源**:

| 优先级 | 源 | 理由 |
|--------|----|----- |
| 1 | producthunt | 竞品新功能发现 |
| 2 | techcrunch | 产品评测、功能分析 |
| 3 | 36kr | 国内产品分析、商业拆解 |
| 4 | hackernews | 科技产品讨论、方案评价 |
| 5 | github | 开源方案、SDK 对比 |
| 6 | reddit | 用户反馈、社区口碑 |
| 7 | zhihu | 深度分析、专业问答 |
| 8 | google_news | 实时新闻、行业动态 |

**弱化信息源**: `bloomberg`（金融）, `bbc`（国际新闻）, `arxiv`（学术论文）

**拆解维度**:

| 维度 | 权重 | 说明 |
|------|------|------|
| 竞品产品能力 | 10 | 竞品的具体功能、产品方案、用户体验设计 |
| 产品方案设计 | 10 | 行业内的产品解决方案、功能设计思路、交互模式 |
| 用户需求与反馈 | 9 | 用户痛点、需求变化、产品使用反馈、口碑评价 |
| 技术能力演进 | 8 | 新技术如何赋能产品能力、API/SDK 能力对比 |
| 市场渗透与数据 | 7 | 市场份额、用户量、活跃度等关键产品指标 |
| 商业模式创新 | 6 | 新的产品变现方式、定价策略、增长策略 |

**搜索词风格**: 产品功能级别的具体描述
```
✅ "微信支付 刷掌支付 产品方案"
❌ "移动支付趋势"
✅ "Stripe payment link feature 2026"
❌ "fintech industry overview"
```

### 3.2 技术负责人 / CTO

**匹配关键词**: `CTO`, `技术负责人`, `tech lead`, `架构师`, `技术`, `engineer`, `developer`

**优先信息源**:

| 优先级 | 源 | 理由 |
|--------|----|----- |
| 1 | hackernews | 技术讨论、方案评价 |
| 2 | github | 开源项目、技术架构 |
| 3 | arxiv | 前沿技术、算法研究 |
| 4 | techcrunch | 技术产品动态 |
| 5 | reddit | 技术社区讨论 |
| 6 | zhihu | 技术深度分析 |
| 7 | google_news | 技术新闻 |

**弱化信息源**: `bloomberg`, `bbc`, `xiaohongshu`, `weibo`

**拆解维度**:

| 维度 | 权重 | 说明 |
|------|------|------|
| 技术架构方案 | 10 | 业界主流技术方案、架构设计、技术选型 |
| 开源生态 | 9 | 开源项目、SDK、框架的发展和对比 |
| 技术趋势 | 9 | 新技术的落地实践、技术演进方向 |
| 性能与安全 | 8 | 性能优化方案、安全最佳实践、可靠性设计 |
| 竞品技术实现 | 8 | 竞品的技术架构、API 设计、技术博客 |
| 人才与团队 | 5 | 技术人才市场、团队组织方式 |

**搜索词风格**: 技术方案级别
```
✅ "payment gateway API design patterns"
❌ "支付行业趋势"
✅ "Stripe vs Adyen API comparison"
❌ "支付公司融资"
```

### 3.3 投资分析师

**匹配关键词**: `投资`, `分析师`, `investor`, `VC`, `投资人`, `基金`, `analyst`

**优先信息源**:

| 优先级 | 源 | 理由 |
|--------|----|----- |
| 1 | bloomberg | 金融分析、企业财报 |
| 2 | 36kr | 融资事件、商业分析 |
| 3 | google_news | 行业新闻、公告 |
| 4 | techcrunch | 科技公司动态 |
| 5 | hackernews | 行业讨论 |
| 6 | twitter | KOL 观点、实时动态 |

**弱化信息源**: `github`, `arxiv`, `bilibili`, `xiaohongshu`

**拆解维度**:

| 维度 | 权重 | 说明 |
|------|------|------|
| 投融资动态 | 10 | 融资、并购、IPO、估值变化 |
| 财务与增长 | 10 | 营收、利润、GMV、用户增长等关键财务指标 |
| 竞争格局 | 9 | 市场份额、竞品对比、行业集中度 |
| 商业模式 | 9 | 盈利模式、变现能力、单位经济模型 |
| 政策风险 | 7 | 监管政策、合规要求、政策风险 |
| 市场规模 | 7 | TAM/SAM/SOM、增长率预测、渗透率 |

**搜索词风格**: 商业和财务层面
```
✅ "微信支付 GMV 市场份额 2026"
❌ "微信支付产品功能"
✅ "Stripe valuation funding 2026"
❌ "Stripe API documentation"
```

### 3.4 运营 / 市场

**匹配关键词**: `运营`, `市场`, `marketing`, `growth`, `增长`, `运营经理`

**优先信息源**:

| 优先级 | 源 | 理由 |
|--------|----|----- |
| 1 | google_news | 行业新闻 |
| 2 | 36kr | 行业分析 |
| 3 | zhihu | 用户分析、行业讨论 |
| 4 | weibo | 用户舆情、热点 |
| 5 | xiaohongshu | 用户体验分享 |
| 6 | reddit | 社区反馈 |
| 7 | twitter | 实时讨论 |
| 8 | techcrunch | 产品运营动态 |

**弱化信息源**: `arxiv`, `github`, `bloomberg`

**拆解维度**:

| 维度 | 权重 | 说明 |
|------|------|------|
| 用户增长策略 | 10 | 获客方式、增长黑客、用户裂变、运营活动 |
| 用户行为与反馈 | 10 | 用户画像、使用习惯、NPS、评价 |
| 竞品运营动作 | 9 | 竞品的运营活动、推广策略、品牌营销 |
| 渠道与分发 | 8 | 渠道布局、合作伙伴、分发策略 |
| 内容与口碑 | 8 | 社交媒体讨论、KOL 评价、用户口碑 |
| 市场数据 | 7 | 市场份额、渗透率、用户量趋势 |

**搜索词风格**: 运营和市场层面
```
✅ "微信支付 红包 运营活动 春节"
❌ "支付架构设计"
✅ "payment app user acquisition strategy"
❌ "payment API documentation"
```

---

## 4. 默认策略（无角色匹配时）

当 `request.role` 未设置或未匹配到任何预置角色时，使用通用默认策略：

**推荐源**: 全部 16 个源（按 SOURCE_REGISTRY 顺序）

**拆解维度**:

| 维度 | 权重 | 说明 |
|------|------|------|
| 竞品/玩家动态 | 8 | 主要参与者最近做了什么 |
| 技术/产品维度 | 8 | 新技术、新产品、新能力 |
| 市场/用户维度 | 7 | 用户行为变化、市场规模、渗透率 |
| 政策/监管维度 | 6 | 政策变化、合规要求 |
| 趋势/未来维度 | 6 | 行业方向、预测 |
| 资本/投融资维度 | 5 | 融资、并购、IPO |

**搜索词风格**: "搜索词要具体，避免搜泛泛的大词"

---

## 5. 源选择算法

```mermaid
flowchart TB
    A[用户输入 request.role] --> B{匹配角色?}
    B -->|是| C[获取 RoleStrategy]
    B -->|否| D[getDefaultStrategy]

    C --> E[构建推荐源]
    E --> F[1. 添加 preferredSources]
    F --> G[2. 添加非弱化的其他源]
    G --> H[3. 排除 deprioritizedSources]

    D --> I[使用全部 16 个源]

    H --> J[生成 sourceGuideText]
    I --> J

    J --> K[注入 Decomposer Prompt]
    K --> L[LLM 按指导分配搜索词]
    L --> M[Searcher 执行搜索]

    M --> N{源在 SOURCE_COMMANDS 中?}
    N -->|是| O[execOpencli]
    N -->|否| P[webSearchFallback]

    O --> Q{有结果?}
    Q -->|是| R[返回结果]
    Q -->|否| S{Browser 模式?}
    S -->|是| P
    S -->|否| T[返回空]
```

### 匹配逻辑

```typescript
const strategy = ROLE_STRATEGIES.find(s =>
  s.keywords.some(kw => role.includes(kw.toLowerCase()))
);
```

- 对 `request.role` 执行 `.toLowerCase()` 后，检查是否**包含**任何角色关键词
- 首个匹配即返回（不支持多角色）
- 关键词设计时考虑了中英文混用场景

---

## 6. 源别名标准化

LLM 在生成搜索查询时可能使用非标准的源名称。`validateSource()` 维护别名映射：

| LLM 可能输出 | 标准化为 |
|-------------|----------|
| `product_hunt` | `producthunt` |
| `product hunt` | `producthunt` |
| `tech_crunch` | `techcrunch` |
| `tech crunch` | `techcrunch` |
| `36氪` | `36kr` |
| `36 kr` | `36kr` |
| 其他未知值 | `web_search`（兜底） |

标准化后，未知源不会被丢弃，而是降级为 `web_search` 通用搜索。
