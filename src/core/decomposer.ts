/**
 * Decomposer — 意图拆解器
 * 
 * 把用户的模糊主题拆解为多维度、多角度的具体搜索查询。
 * 这是整个系统最核心的模块 — 搜索质量 90% 取决于这里。
 */

import type { ResearchRequest, SearchDimension, SearchQuery, SearchSource } from "./types";
import { getSourceStrategy } from "../source-strategy/index";

/** 可用的 opencli-rs Public 模式源 */
const PUBLIC_SOURCES: SearchSource[] = [
  "google_news",
  "hackernews",
  "arxiv",
  "wikipedia",
  "bloomberg",
  "bbc",
  // ── 产品分析类（NEW）──
  "producthunt",
  "techcrunch",
  "36kr",
  "github",
  // ── 视频/多媒体类 ──
  "youtube",
];

/** 需要浏览器的源 */
const BROWSER_SOURCES: SearchSource[] = [
  "reddit",
  "twitter",
  "zhihu",
  "weibo",
  "bilibili",
  "xiaohongshu",
];

/**
 * 生成意图拆解的 prompt
 *
 * 核心改进：根据角色策略动态调整：
 * 1. 拆解维度（产品经理看产品能力，投资人看财务数据）
 * 2. 信息源推荐（产品经理优先 Product Hunt / TechCrunch）
 * 3. 搜索词风格（产品经理搜具体功能，不搜大趋势）
 */
function buildDecomposePrompt(request: ResearchRequest): string {
  const lang = request.language === "en" ? "English" : "中文";
  const strategy = getSourceStrategy(request);

  // 动态生成维度指导
  const dimensionsGuide = strategy.dimensions
    .sort((a, b) => b.weight - a.weight)
    .map((d) => `   - ${d.name}（权重 ${d.weight}/10）：${d.description}`)
    .join("\n");

  // 角色提示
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

/**
 * 从 LLM 响应中提取 JSON
 */
function extractJSON(text: string): any {
  // 尝试直接解析
  try {
    return JSON.parse(text);
  } catch {}

  // 尝试提取 code block 中的 JSON
  const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {}
  }

  // 尝试找到第一个 { 和最后一个 }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    try {
      return JSON.parse(text.substring(start, end + 1));
    } catch {}
  }

  throw new Error("无法从 LLM 响应中提取 JSON");
}

/**
 * 调用 LLM 进行意图拆解
 */
export async function decompose(request: ResearchRequest): Promise<SearchDimension[]> {
  const prompt = buildDecomposePrompt(request);

  // 使用 Bun 的 fetch 调用 LLM（这里我们用一个通用接口，实际通过 CLI wrapper 调用）
  const response = await callLLM(prompt);
  const parsed = extractJSON(response);

  if (!parsed.dimensions || !Array.isArray(parsed.dimensions)) {
    throw new Error("LLM 返回的格式不正确，缺少 dimensions 数组");
  }

  // 验证和清洗
  const dimensions: SearchDimension[] = parsed.dimensions.map((d: any) => ({
    name: d.name,
    description: d.description || "",
    queries: (d.queries || []).map((q: any) => ({
      keyword: q.keyword,
      source: validateSource(q.source),
      lang: q.lang || (request.language === "en" ? "en" : "zh"),
      dimension: d.name,
    })),
  }));

  return dimensions;
}

/**
 * 基于搜索结果中的新线索，生成追踪搜索词
 */
export async function decomposeFollowUp(
  request: ResearchRequest,
  leads: string[],
  previousQueries: string[]
): Promise<SearchDimension[]> {
  if (leads.length === 0) return [];

  const strategy = getSourceStrategy(request);
  const sourceList = strategy.recommendedSources
    .map((s) => s.id)
    .join(", ");

  const prompt = `你是行业研究分析师。基于第一轮搜索发现的线索，生成追踪搜索词。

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

  const response = await callLLM(prompt);
  const parsed = extractJSON(response);

  return (parsed.dimensions || []).map((d: any) => ({
    name: d.name,
    description: d.description || "",
    queries: (d.queries || []).map((q: any) => ({
      keyword: q.keyword,
      source: validateSource(q.source),
      lang: q.lang || "zh",
      dimension: d.name,
    })),
  }));
}

export function validateSource(source: string): SearchSource {
  const valid: SearchSource[] = [
    ...PUBLIC_SOURCES,
    ...BROWSER_SOURCES,
    "web_search",
  ];
  // 兼容 LLM 可能返回的别名
  const aliases: Record<string, SearchSource> = {
    "product_hunt": "producthunt",
    "product hunt": "producthunt",
    "tech_crunch": "techcrunch",
    "tech crunch": "techcrunch",
    "36氪": "36kr",
    "36 kr": "36kr",
    "you_tube": "youtube",
    "you tube": "youtube",
  };
  const normalized = aliases[source.toLowerCase()] || source;
  if (valid.includes(normalized as SearchSource)) {
    return normalized as SearchSource;
  }
  return "web_search";
}

/**
 * 调用 LLM 的通用接口
 * 支持 OpenAI / Anthropic / 通义千问(DashScope) 等 OpenAI 兼容协议
 */
export async function callLLM(prompt: string): Promise<string> {
  // 策略：使用 LLM API 调用
  // 支持多种 API Key 环境变量，按优先级检测
  const apiKey =
    process.env.OPENAI_API_KEY ||
    process.env.ANTHROPIC_API_KEY ||
    process.env.DASHSCOPE_API_KEY;

  // 自动检测通义千问 DashScope：如果使用 DASHSCOPE_API_KEY 且未手动指定 base/model，则自动配置
  const isDashScope = !process.env.OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY && !!process.env.DASHSCOPE_API_KEY;
  const apiBase = process.env.LLM_API_BASE || (isDashScope ? "https://dashscope.aliyuncs.com/compatible-mode/v1" : "https://api.openai.com/v1");
  const model = process.env.LLM_MODEL || (isDashScope ? "qwen-plus" : "gpt-4o");

  if (apiKey) {
    return await callLLMAPI(apiBase, apiKey, model, prompt);
  }

  // Fallback: 写文件方式 — 用于 CodeBuddy 交互模式
  return await callLLMViaFile(prompt);
}

async function callLLMAPI(base: string, key: string, model: string, prompt: string): Promise<string> {
  const isAnthropic = base.includes("anthropic") || key.startsWith("sk-ant-");

  if (isAnthropic) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const data = await res.json() as any;
    return data.content?.[0]?.text || JSON.stringify(data);
  }

  // OpenAI compatible
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
      max_tokens: 4096,
    }),
  });
  const data = await res.json() as any;
  return data.choices?.[0]?.message?.content || JSON.stringify(data);
}

async function callLLMViaFile(prompt: string): Promise<string> {
  // 将 prompt 写入临时文件，等待外部 LLM 处理
  const tmpDir = "/tmp/deep-research";
  await Bun.write(`${tmpDir}/prompt.md`, prompt);
  console.log(`\n📝 LLM Prompt 已写入: ${tmpDir}/prompt.md`);
  console.log("⏳ 等待 LLM 响应...\n");

  // 如果响应文件已存在，读取它
  const responsePath = `${tmpDir}/response.json`;
  try {
    const file = Bun.file(responsePath);
    if (await file.exists()) {
      return await file.text();
    }
  } catch {}

  throw new Error(
    "未配置 LLM API。请设置以下任一环境变量:\n" +
    "  OPENAI_API_KEY=sk-xxx           (OpenAI / OpenAI 兼容)\n" +
    "  ANTHROPIC_API_KEY=sk-ant-xxx    (Anthropic)\n" +
    "  DASHSCOPE_API_KEY=sk-xxx        (通义千问 DashScope)\n" +
    "\n可选配置:\n" +
    "  LLM_MODEL=gpt-4o                (默认: gpt-4o / qwen-plus)\n" +
    "  LLM_API_BASE=https://...        (自定义 API 地址)"
  );
}
