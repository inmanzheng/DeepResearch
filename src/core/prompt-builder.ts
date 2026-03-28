/**
 * Prompt Builder — 纯函数 Prompt 构建器
 *
 * 从 decomposer / filterer / analyzer / reporter / engine 中提取的所有 Prompt 构建逻辑。
 * 这些函数不依赖 callLLM，只负责生成 Prompt 文本字符串。
 *
 * 用于 Web APP 的 Prompt 模式：
 *   Web APP → 调用这些函数生成 Prompt → 用户复制到 CodeBuddy → CodeBuddy 执行
 */

import type {
  ResearchRequest,
  SearchDimension,
  SearchResult,
  SearchRound,
  SearchResultItem,
  Insight,
  PromptPackage,
  PromptStage,
  SearchStrategy,
  FeedItem,
} from "./types";
import { getSourceStrategy } from "../source-strategy/index";

// ────────────────────────────────────────────
// 1. 方向分解 Prompt（来自 decomposer.ts）
// ────────────────────────────────────────────

/**
 * 生成意图拆解 Prompt（原 decomposer.ts 中的 buildDecomposePrompt）
 */
export function buildDecomposePrompt(request: ResearchRequest): string {
  const lang = request.language === "en" ? "English" : "中文";
  const strategy = getSourceStrategy(request);

  const dimensionsGuide = strategy.dimensions
    .sort((a, b) => b.weight - a.weight)
    .map((d) => `   - ${d.name}（权重 ${d.weight}/10）：${d.description}`)
    .join("\n");

  const roleContext = strategy.matchedRole
    ? `\n\n## 🎯 角色视角指导\n\n${strategy.focusDescription}\n\n## 🔍 搜索词风格\n\n${strategy.queryStyleGuide}`
    : "";

  return `你是一位顶级的行业研究分析师。你的任务是将一个高层研究主题拆解为具体的、可搜索的查询词。

## 研究请求
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解该主题的全景信息"}
- **角色/立场**: ${request.role || "行业研究员"}
${roleContext}

## 拆解要求

1. **多维度拆解** — 从以下维度思考（按重要性排序，优先覆盖高权重维度）：
${dimensionsGuide}

2. **搜索词要具体** — 不要搜"线上支付趋势"这种大词，要搜"美团 2026 支付新功能"、"Stripe payment link feature"这种具体的

3. **覆盖面要广** — 每个维度至少 3 个不同角度的搜索词

4. **语言多样** — 中文主题也要包含英文搜索词（搜海外信息），特别是产品分析类信息源用英文搜索效果更好

## 可用信息源

${strategy.sourceGuideText}

## 输出格式

请严格按以下 JSON 格式输出，不要添加任何其他文字：

{
  "dimensions": [
    {
      "name": "维度名称",
      "description": "为什么这个维度重要",
      "queries": [
        {
          "keyword": "具体搜索关键词",
          "source": "producthunt",
          "lang": "en",
          "dimension": "维度名称"
        }
      ]
    }
  ]
}

每个维度生成 3-5 个搜索查询，总共生成 15-30 个搜索查询。
高权重维度分配更多搜索词。
用 ${lang} 回答，搜索词根据目标信息源选择合适的语言。`;
}

// ────────────────────────────────────────────
// 2. 用户反馈微调 Prompt（来自 engine.ts）
// ────────────────────────────────────────────

/**
 * 生成用户反馈微调 Prompt（原 engine.ts 中的 _regenerateWithFeedback）
 */
export function buildFeedbackPrompt(
  request: ResearchRequest,
  currentDimensions: SearchDimension[],
  userNotes: string,
  customSources?: string[]
): string {
  const currentDimensionsSummary = currentDimensions.map((d) => ({
    name: d.name,
    description: d.description,
    queries: d.queries.map((q) => ({ keyword: q.keyword, source: q.source })),
  }));

  const sourcesConstraint =
    customSources && customSources.length > 0
      ? `\n\n## 用户指定的搜索平台（仅使用这些）\n${customSources.join(", ")}`
      : "";

  return `你是行业研究分析师。用户已查看了 AI 初步生成的搜索方向，并给出了反馈。请根据反馈调整搜索维度和关键词。

## 原始研究
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解该主题"}
- **角色**: ${request.role || "研究员"}

## AI 当前生成的搜索方向
${JSON.stringify(currentDimensionsSummary, null, 2)}

## 用户反馈
${userNotes}
${sourcesConstraint}

## 要求
1. 保留用户认可的维度和关键词
2. 根据用户反馈调整/删除/新增维度和关键词
3. 如果用户指定了搜索平台，关键词只使用这些平台
4. 搜索词要具体、可搜索

## 输出格式
严格按 JSON 格式输出：
{
  "dimensions": [
    {
      "name": "维度名称",
      "description": "维度描述",
      "queries": [
        { "keyword": "搜索关键词", "source": "平台", "lang": "zh", "dimension": "维度名称" }
      ]
    }
  ]
}`;
}

// ────────────────────────────────────────────
// 3. 线索追踪 Prompt（来自 decomposer.ts）
// ────────────────────────────────────────────

/**
 * 生成线索追踪 Prompt（原 decomposer.ts 中的 decomposeFollowUp 内部 prompt）
 */
export function buildFollowUpPrompt(
  request: ResearchRequest,
  leads: string[],
  previousQueries: string[]
): string {
  const strategy = getSourceStrategy(request);
  const sourceList = strategy.recommendedSources.map((s) => s.id).join(", ");

  return `你是行业研究分析师。基于第一轮搜索发现的线索，生成追踪搜索词。

## 原始研究主题
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解"}
- **角色**: ${request.role || "研究员"}

## 发现的新线索
${leads.map((l, i) => `${i + 1}. ${l}`).join("\n")}

## 已搜索过的关键词（避免重复）
${previousQueries.join(", ")}

## 要求
- 基于新线索生成 5-10 个具体搜索查询
- 不要重复已搜索的关键词
- 追踪有价值的线索，深入挖掘
${strategy.matchedRole ? `\n## 角色视角\n${strategy.focusDescription}\n` : ""}
输出格式同上，JSON 格式包含 dimensions 数组。
推荐使用的信息源: ${sourceList}, web_search
${strategy.queryStyleGuide ? `\n搜索词风格: ${strategy.queryStyleGuide}` : ""}`;
}

// ────────────────────────────────────────────
// 4. 角色筛选 Prompt（来自 filterer/index.ts）
// ────────────────────────────────────────────

/**
 * 将搜索结果格式化为 Prompt 用的文本
 */
function formatResultsForPrompt(results: SearchResult[]): string {
  return results
    .map((r, i) => {
      return `[${i + 1}] ${r.title}
来源: ${r.sourceName} | 搜索词: ${r.query.keyword}
URL: ${r.url}
摘要: ${r.snippet || "(无摘要)"}`;
    })
    .join("\n\n---\n\n");
}

/**
 * 生成角色视角筛选 Prompt（原 filterer/index.ts 中的 buildFilterPrompt）
 */
export function buildFilterPrompt(
  request: ResearchRequest,
  results: SearchResult[]
): string {
  const resultsText = formatResultsForPrompt(results);
  const count = results.length;

  return `你是一位资深的信息筛选专家。你的任务是从**${request.role}**的视角，判断以下搜索结果是否与研究目标相关，是否在该角色的关注范围和决策权限内。

## 研究背景
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解该主题"}
- **角色**: ${request.role}

## 筛选原则

作为 **${request.role}**，你应该：

1. **保留**以下类型的信息：
   - 与该角色的日常工作职责直接相关的
   - 该角色可以基于此信息做出决策或行动的
   - 对该角色理解行业竞争格局有帮助的产品/方案/策略信息
   - 与研究主题和研究目的直接相关的行业数据和趋势

2. **舍弃**以下类型的信息：
   - 与研究主题完全无关的噪音信息
   - 不在该角色权限范围内的信息（如产品经理不需要关注纯财务审计、法务合规细节、人事任命等）
   - 过于泛泛的行业概述，没有提供具体可操作的信息
   - 重复/冗余的信息（与其他保留条目高度重叠）
   - 时效性过期的旧信息

## 待筛选的搜索结果（共 ${count} 条）

${resultsText}

## 输出格式

请严格按以下 JSON 格式输出：

{
  "results": [
    {
      "index": 1,
      "keep": true,
      "reason": "保留原因（简短说明为什么对${request.role}有价值）"
    },
    {
      "index": 2,
      "keep": false,
      "reason": "舍弃原因（简短说明为什么不在${request.role}的关注范围内）"
    }
  ]
}

- 对每一条搜索结果都必须给出判断（index 从 1 开始）
- keep: true 保留，false 舍弃
- reason: 简短说明保留/舍弃的理由

只输出 JSON，不要其他文字。`;
}

// ────────────────────────────────────────────
// 5. 分析 Prompt（来自 analyzer/index.ts）
// ────────────────────────────────────────────

/**
 * 生成搜索结果分析 Prompt（v2 — 支持全文深度分析 + 产品细节提取）
 */
export function buildAnalyzePrompt(
  request: ResearchRequest,
  results: SearchResult[]
): string {
  // 检查是否有全文内容
  const hasFullContent = results.some((r) => r.fullContent);

  const resultsText = results
    .map((r, i) => {
      let text = `[${i + 1}] ${r.title}
来源: ${r.sourceName} | 搜索词: ${r.query.keyword}
URL: ${r.url}
摘要: ${r.snippet || "(无摘要)"}
${r.author ? `作者: ${r.author}` : ""}`;

      if (r.fullContent) {
        const contentPreview = r.fullContent.substring(0, 3000);
        text += `\n\n--- 全文内容（前 3000 字） ---\n${contentPreview}`;
      }
      if (r.images && r.images.length > 0) {
        text += `\n图片资源: ${r.images.slice(0, 5).join(", ")}`;
      }
      if (r.videos && r.videos.length > 0) {
        text += `\n视频资源: ${r.videos.join(", ")}`;
      }

      return text;
    })
    .join("\n\n" + "═".repeat(40) + "\n\n");

  const productDetailsSection = hasFullContent
    ? `
      "features": ["功能1", "功能2"],
      "pricing": "定价信息（如有）",
      "productDetails": {
        "name": "产品名称",
        "tagline": "一句话定位",
        "coreFeatures": ["核心功能1", "核心功能2"],
        "targetAudience": "目标用户群",
        "techStack": ["技术栈/API（如有）"],
        "userFeedback": "用户评价摘要（如有）"
      },`
    : "";

  const productAnalysisInstruction = hasFullContent
    ? `
- features: 从全文中提取产品的具体功能列表（不是泛泛描述，要具体功能点）
- pricing: 如果文中提到定价、套餐、费用，提取出来
- productDetails: 提取结构化的产品细节信息
  - name: 产品/服务的名称
  - tagline: 一句话产品定位
  - coreFeatures: 2-5 个核心功能点（从全文中精确提取）
  - targetAudience: 目标用户群体
  - techStack: 涉及的技术栈、API、SDK（如有）
  - userFeedback: 用户评价/反馈的摘要（如有）
- 如果全文中没有相关产品细节，对应字段可以省略`
    : "";

  return `你是顶级行业研究分析师${hasFullContent ? "，且擅长从产品全文中提取微观细节" : ""}。分析以下搜索结果，提取对研究目标有价值的洞察。

## 研究背景
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解"}
- **角色**: ${request.role || "研究员"}

## 搜索结果 (共 ${results.length} 条${hasFullContent ? "，部分含全文内容" : ""})

${resultsText}

## 分析要求

对每条有价值的搜索结果进行分析（跳过明显不相关的），输出 JSON 格式：

{
  "insights": [
    {
      "sourceIndex": 1,
      "relevanceScore": 8,
      "soWhat": "这条信息意味着...",
      "keyFacts": ["事实1", "事实2"],
      "newLeads": ["可以进一步搜索的方向"],${productDetailsSection}
    }
  ]
}

- relevanceScore: 0-10，只保留 ≥ 5 的结果
- soWhat: 用一句话说明这条信息对"${request.purpose || request.topic}"的意义
- keyFacts: 提取 1-3 个关键事实${hasFullContent ? "（优先从全文内容中提取具体事实，而非摘要中的泛泛描述）" : ""}
- newLeads: 如果这条结果暴露了新的值得追踪的方向，写出来（可以为空数组）${productAnalysisInstruction}

只输出 JSON，不要其他文字。`;
}

// ────────────────────────────────────────────
// 6. 报告生成 Prompt（来自 reporter/index.ts）
// ────────────────────────────────────────────

/**
 * 生成报告 Prompt（原 reporter/index.ts 中的 generateReport 内部 prompt）
 */
export function buildReportPrompt(
  request: ResearchRequest,
  rounds: SearchRound[]
): string {
  const allInsights = rounds.flatMap((r) => r.insights);
  const allResults = rounds.flatMap((r) => r.results);
  const topInsights = allInsights
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .slice(0, 20);

  const insightsText = topInsights
    .map((insight, i) => {
      return `[${i + 1}] 相关性: ${insight.relevanceScore}/10
标题: ${insight.source.title}
来源: ${insight.source.sourceName} | URL: ${insight.source.url}
So What: ${insight.soWhat}
关键事实: ${insight.keyFacts.join("; ")}`;
    })
    .join("\n\n");

  return `你是顶级行业研究分析师。基于以下搜索结果和分析洞察，生成一份专业的研究报告。

## 研究请求
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解"}
- **角色**: ${request.role || "研究员"}

## 搜索统计
- 总搜索轮数: ${rounds.length}
- 总搜索次数: ${allResults.length}
- 有效洞察数: ${allInsights.length}

## Top 洞察

${insightsText}

## 输出要求

生成 JSON 格式的研究报告：

{
  "executiveSummary": "一段话的执行摘要，直接可以发给老板",
  "keyFindings": [
    {
      "title": "发现标题",
      "content": "详细内容",
      "importance": 5,
      "sources": ["来源URL"]
    }
  ],
  "competitorMatrix": [
    {
      "name": "竞品名",
      "recentMoves": ["动态1", "动态2"],
      "threatLevel": "high",
      "notes": "备注"
    }
  ],
  "trends": ["趋势1", "趋势2"],
  "risksAndOpportunities": {
    "risks": ["风险1"],
    "opportunities": ["机会1"]
  },
  "actionItems": ["建议1", "建议2"]
}

- keyFindings: 按重要性排序，importance 1-5
- competitorMatrix: 如果主题涉及竞品分析则包含，否则为空数组
- 用中文输出

只输出 JSON，不要其他文字。`;
}

// ────────────────────────────────────────────
// 7. 搜索执行 Prompt（综合搜索+筛选+分析，给 CodeBuddy Skill）
// ────────────────────────────────────────────

/**
 * 生成搜索执行的完整 Prompt — 给 CodeBuddy Skill 使用
 * 将搜索维度 + 筛选规则 + 分析要求组合为一个完整的执行指令
 */
export function buildSearchExecutionPrompt(
  request: ResearchRequest,
  dimensions: SearchDimension[],
  customSources?: string[]
): string {
  const allQueries = dimensions.flatMap((d) => d.queries);
  const dimensionsJson = JSON.stringify(dimensions, null, 2);

  const sourcesNote = customSources?.length
    ? `\n注意：仅使用以下平台搜索：${customSources.join(", ")}`
    : "";

  return `你是 DeepResearch 搜索执行器。请按以下要求执行搜索任务。

## 研究背景
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解该主题"}
- **角色**: ${request.role || "研究员"}
${sourcesNote}

## 搜索维度和查询词

${dimensionsJson}

共 ${dimensions.length} 个维度，${allQueries.length} 个搜索查询。

## 执行步骤

### 步骤 1：执行搜索
对每个 query，使用浏览器搜索对应的平台，获取搜索结果。
每个查询获取 5-10 条结果（标题、URL、摘要、作者、日期）。

### 步骤 2：角色视角筛选
以"${request.role || "研究员"}"的视角，判断每条结果是否有价值：
- 保留：与角色职责直接相关、可用于决策的信息
- 舍弃：与研究主题无关的噪音、不在角色权限内的信息

### 步骤 3：分析评分
对保留的每条结果：
- relevanceScore (0-10): 相关性评分
- soWhat: 这条信息对研究目标意味着什么
- keyFacts: 提取 1-3 个关键事实
- newLeads: 发现的新线索

## 输出格式

请严格按以下 JSON 格式输出：

{
  "items": [
    {
      "id": "sr-1",
      "title": "文章标题",
      "url": "https://...",
      "snippet": "摘要",
      "sourceName": "平台名",
      "searchedAt": "2026-03-27T...",
      "dimension": "所属维度",
      "relevanceScore": 8,
      "recommended": true,
      "soWhat": "这条信息意味着...",
      "keyFacts": ["事实1", "事实2"]
    }
  ],
  "rounds": [
    {
      "round": 1,
      "dimensions": [...],
      "results": [...],
      "filteredResults": [...],
      "insights": [...],
      "newLeads": [...]
    }
  ]
}

- recommended: relevanceScore >= 8 时为 true
- 只保留 relevanceScore >= 5 的结果
- 只输出 JSON，不要其他文字。`;
}

// ────────────────────────────────────────────
// 8. 深入研究 Prompt
// ────────────────────────────────────────────

/**
 * 生成深入研究 Prompt — 对用户选中的条目进行深入搜索分析
 */
export function buildDeepDivePrompt(
  request: ResearchRequest,
  selectedItems: SearchResultItem[]
): string {
  const itemsList = selectedItems
    .map(
      (item, i) => `[${i + 1}] ${item.title}
  URL: ${item.url}
  维度: ${item.dimension}
  评分: ${item.relevanceScore}/10
  So What: ${item.soWhat}
  关键事实: ${item.keyFacts.join("; ")}`
    )
    .join("\n\n");

  return `你是 DeepResearch 深入研究执行器。请对以下用户选中的条目进行深入研究。

## 研究背景
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解该主题"}
- **角色**: ${request.role || "研究员"}

## 用户选中的条目（共 ${selectedItems.length} 条）

${itemsList}

## 执行步骤

对每一条选中的内容：

1. **构建子研究主题** — 以"${request.topic} - 深入: [条目标题]"为主题
2. **生成搜索词** — 围绕该条目的 soWhat 和关键事实，生成 5-8 个具体搜索词
3. **执行搜索** — 使用浏览器在相关平台搜索
4. **分析结果** — 提取新洞察，评分，标记关键事实

## 输出格式

请严格按以下 JSON 格式输出：

{
  "rounds": [
    {
      "round": 1,
      "dimensions": [{"name": "...", "description": "...", "queries": [...]}],
      "results": [{"title": "...", "url": "...", "snippet": "...", "sourceName": "...", "searchedAt": "..."}],
      "insights": [
        {
          "source": {"title": "...", "url": "...", "sourceName": "...", "snippet": "...", "searchedAt": "..."},
          "relevanceScore": 8,
          "soWhat": "...",
          "keyFacts": ["..."],
          "newLeads": ["..."]
        }
      ],
      "newLeads": ["..."]
    }
  ],
  "insights": [
    {
      "relevanceScore": 8,
      "soWhat": "...",
      "keyFacts": ["..."],
      "newLeads": ["..."],
      "source": {"title": "...", "url": "...", "sourceName": "...", "snippet": "...", "searchedAt": "..."}
    }
  ]
}

只输出 JSON，不要其他文字。`;
}

// ────────────────────────────────────────────
// 9. PromptPackage 包装器
// ────────────────────────────────────────────

/**
 * 将 Prompt 文本包装为标准 PromptPackage 结构
 */
export function wrapPromptPackage(
  stage: PromptStage,
  taskId: string,
  request: ResearchRequest,
  promptText: string,
  extraPayload: Record<string, unknown> = {}
): PromptPackage {
  return {
    skill: `deep-research-${stage}`,
    version: "1.0",
    context: {
      taskId,
      topic: request.topic,
      purpose: request.purpose,
      role: request.role,
    },
    payload: {
      prompt: promptText,
      ...extraPayload,
    },
  };
}

// ────────────────────────────────────────────
// 10. 信息流搜索 Prompt（基于 SearchStrategy 配置）
// ────────────────────────────────────────────

/**
 * 基于搜索策略配置生成信息流搜索 Prompt
 * 与 buildSearchExecutionPrompt 的区别：
 *   - 使用 SearchStrategy 而非 ResearchRequest + SearchDimension
 *   - 输出格式包含 innovationScore / productIdea / prdTitle / difficulty 扩展字段
 *   - Prompt 语境面向创新情报发现而非学术研究
 */
export function buildFeedSearchPrompt(strategy: SearchStrategy): string {
  const allQueries = strategy.dimensions.flatMap((d) => d.queries);
  const dimensionsJson = JSON.stringify(strategy.dimensions, null, 2);

  const rssSection =
    strategy.rssFeeds.length > 0
      ? `\n### RSS 订阅源（优先检查）\n${strategy.rssFeeds.map((r) => `- ${r.name}: ${r.url} [${r.category}]`).join("\n")}\n`
      : "";

  const sourcesSection = strategy.enabledSources.length > 0
    ? `\n### 启用的搜索渠道\n${strategy.enabledSources.join(", ")}\n`
    : "";

  return `${strategy.roleDescription}

## 你的任务

根据以下搜索策略配置，执行多源搜索，发现可嫁接到微信支付上的产品创新和技术能力。

## 角色定位
- **角色**: ${strategy.roleName}
${sourcesSection}${rssSection}
## 搜索维度和查询词

${dimensionsJson}

共 ${strategy.dimensions.length} 个维度，${allQueries.length} 个搜索查询。

## 执行步骤

### 步骤 1：执行搜索
对每个 query，使用 web_search 工具搜索，获取搜索结果。
每个查询获取 5-10 条结果（标题、URL、摘要）。

### 步骤 2：双维度评分筛选
以"${strategy.roleName}"的视角，对每条结果打两个分：

**相关性评分（relevanceScore 0-10）— 和微信支付的产品可嫁接性**
- 9-10分：直接可以做成微信支付的新功能/新产品
- 7-8分：稍加改造就能适配微信支付生态
- 5-6分：有启发性，需要较大改造
- 5分以下：丢弃

**创新性评分（innovationScore 0-10）— 是否是新东西**
- 9-10分：全新概念，市场上没人做过
- 7-8分：已有概念的显著升级
- 5-6分：渐进式改进
- 5分以下：丢弃

只保留 relevanceScore ≥ ${strategy.filterConfig.minRelevanceScore} 且 innovationScore ≥ ${strategy.filterConfig.minInnovationScore} 的结果。

### 步骤 3：产品方案联想（最重要！）
对每条保留的结果，必须写出：
- **productIdea**: 如果微信支付要做类似的事，产品形态会是什么？适合哪个场景？
- **prdTitle**: 如果要立项，PRD 标题怎么写？（一句话）
- **difficulty**: 预估实现难度（easy/medium/hard）

## 输出格式

请严格按以下 JSON 格式输出：

{
  "items": [
    {
      "id": "feed-1",
      "title": "文章标题",
      "url": "https://...",
      "snippet": "摘要",
      "sourceName": "平台名",
      "searchedAt": "${new Date().toISOString().split("T")[0]}T...",
      "dimension": "所属维度",
      "relevanceScore": 8,
      "innovationScore": 7,
      "recommended": true,
      "soWhat": "这条信息意味着...",
      "keyFacts": ["事实1", "事实2"],
      "productIdea": "微信支付可以做成...，适合...场景",
      "prdTitle": "「PRD标题」",
      "difficulty": "medium"
    }
  ]
}

- recommended: relevanceScore >= 8 或 innovationScore >= 8 时为 true
- 每条结果必须包含 productIdea 和 prdTitle，不能只列新闻不做联想
- 不要给宏观市场报告、行业规模数据——重点关注新产品/新功能/新技术
- Product Hunt 上的小产品也可能有大启发，不要因为公司小就忽略
- AI 相关要特别关注：Agent 支付、对话式支付、智能收银、AI 风控、AI 营销等
- 只输出 JSON，不要其他文字。`;
}

// ────────────────────────────────────────────
// 11. 信息流反馈 Prompt（基于用户标记优化搜索策略）
// ────────────────────────────────────────────

/**
 * 基于用户在信息流中的标记行为，生成反馈 Prompt 来优化搜索策略
 */
export function buildFeedFeedbackPrompt(
  strategy: SearchStrategy,
  valuableItems: FeedItem[],
  irrelevantItems: FeedItem[]
): string {
  const valuableList =
    valuableItems.length > 0
      ? valuableItems
          .map(
            (item, i) =>
              `[✅ ${i + 1}] ${item.title}\n  维度: ${item.dimension} | 相关性: ${item.relevanceScore} | 创新性: ${item.innovationScore}\n  产品联想: ${item.productIdea || "无"}\n  PRD: ${item.prdTitle || "无"}`
          )
          .join("\n\n")
      : "（无标记）";

  const irrelevantList =
    irrelevantItems.length > 0
      ? irrelevantItems
          .map(
            (item, i) =>
              `[❌ ${i + 1}] ${item.title}\n  维度: ${item.dimension} | 相关性: ${item.relevanceScore} | 创新性: ${item.innovationScore}`
          )
          .join("\n\n")
      : "（无标记）";

  const currentDimensions = strategy.dimensions
    .map(
      (d) =>
        `- ${d.name}: ${d.description}\n  关键词: ${d.queries.map((q) => q.keyword).join(", ")}`
    )
    .join("\n");

  return `你是搜索策略优化专家。基于用户对搜索结果的反馈标记，优化搜索策略让下一次搜索更精准。

## 当前角色定位
- **角色**: ${strategy.roleName}
- **描述**: ${strategy.roleDescription}

## 当前搜索策略
${currentDimensions}

## 用户标记为「有价值」的结果（共 ${valuableItems.length} 条）

${valuableList}

## 用户标记为「无关」的结果（共 ${irrelevantItems.length} 条）

${irrelevantList}

## 优化要求

1. 分析用户标记的规律——什么类型的内容被认为有价值，什么被认为无关
2. 基于规律调整搜索维度：
   - 有价值内容多的维度 → 加强（增加更多细分关键词）
   - 无关内容多的维度 → 弱化或删除
   - 如果发现用户感兴趣的新方向 → 新增维度
3. 优化关键词：更具体、更贴近用户真正关心的方向
4. 保持 3-6 个维度，每个维度 3-5 个关键词

## 输出格式

严格按 JSON 格式输出：
{
  "dimensions": [
    {
      "name": "维度名称",
      "description": "维度描述",
      "queries": [
        { "keyword": "搜索关键词", "source": "平台", "lang": "zh", "dimension": "维度名称" }
      ]
    }
  ],
  "changes": [
    "说明做了什么调整及原因"
  ]
}

只输出 JSON，不要其他文字。`;
}
