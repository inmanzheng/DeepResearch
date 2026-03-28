/**
 * Source Strategy — 信息源策略引擎
 *
 * 根据用户角色和研究目的，动态推荐：
 * 1. 优先使用的搜索源列表（按相关性排序）
 * 2. 适合的拆解维度（过滤掉与角色无关的维度）
 * 3. 每个源的使用说明（告诉 Decomposer 这个源适合搜什么）
 *
 * 设计理念：
 * - 产品经理 → 重点 Product Hunt / TechCrunch / 36Kr 产品分析 / GitHub
 *   → 弱化 Bloomberg / BBC 等纯新闻源
 * - 投资分析师 → 重点 Bloomberg / 36Kr 融资 / Crunchbase
 *   → 弱化 Product Hunt / arxiv
 * - 技术负责人 → 重点 HackerNews / arxiv / GitHub / Stack Overflow
 *   → 弱化 Bloomberg / 投融资类
 */

import type { SearchSource, ResearchRequest } from "../core/types";

// ────────────────────────────────────────────
// 1. 信息源元数据
// ────────────────────────────────────────────

/** 信息源描述 */
export interface SourceMeta {
  /** 源 ID */
  id: SearchSource;
  /** 显示名称 */
  name: string;
  /** 适合搜索什么类型的内容 */
  bestFor: string;
  /** 内容特点 */
  contentType: "product" | "news" | "tech" | "academic" | "community" | "analysis" | "general";
  /** 语言偏好 */
  langBias: "en" | "zh" | "both";
}

/** 全部可用信息源的元数据 */
export const SOURCE_REGISTRY: SourceMeta[] = [
  // ── 产品分析类 ──
  {
    id: "producthunt",
    name: "Product Hunt",
    bestFor: "新产品发布、产品能力对比、产品设计理念、创新功能发现",
    contentType: "product",
    langBias: "en",
  },
  {
    id: "techcrunch",
    name: "TechCrunch",
    bestFor: "产品深度评测、功能分析、产品策略解读、科技公司产品动态",
    contentType: "product",
    langBias: "en",
  },
  {
    id: "36kr",
    name: "36氪",
    bestFor: "国内产品分析、商业模式拆解、产品策略深度报道、行业产品对比",
    contentType: "analysis",
    langBias: "zh",
  },
  {
    id: "github",
    name: "GitHub",
    bestFor: "开源产品方案、技术实现方案、SDK/API 能力对比、产品技术架构",
    contentType: "tech",
    langBias: "en",
  },

  // ── 科技/技术类 ──
  {
    id: "hackernews",
    name: "Hacker News",
    bestFor: "科技产品讨论、技术方案评价、行业深度讨论、产品评测对比",
    contentType: "tech",
    langBias: "en",
  },
  {
    id: "arxiv",
    name: "arXiv",
    bestFor: "学术论文、前沿技术研究、算法方案、理论分析",
    contentType: "academic",
    langBias: "en",
  },

  // ── 新闻/财经类 ──
  {
    id: "google_news",
    name: "Google News",
    bestFor: "实时新闻、行业大事件、公司公告、市场动态",
    contentType: "news",
    langBias: "both",
  },
  {
    id: "bloomberg",
    name: "Bloomberg",
    bestFor: "金融分析、企业财报、投融资事件、宏观经济",
    contentType: "news",
    langBias: "en",
  },
  {
    id: "bbc",
    name: "BBC News",
    bestFor: "国际新闻、政策解读、全球市场动态",
    contentType: "news",
    langBias: "en",
  },

  // ── 知识/百科类 ──
  {
    id: "wikipedia",
    name: "Wikipedia",
    bestFor: "概念解释、背景知识、行业术语、历史沿革",
    contentType: "general",
    langBias: "both",
  },

  // ── 视频/多媒体类 ──
  {
    id: "youtube",
    name: "YouTube",
    bestFor: "产品演示视频、评测 Demo、技术讲座、功能 Walkthrough、使用教程",
    contentType: "product",
    langBias: "en",
  },

  // ── 社区/社交类 ──
  {
    id: "reddit",
    name: "Reddit",
    bestFor: "用户真实反馈、产品体验讨论、功能需求吐槽、社区口碑",
    contentType: "community",
    langBias: "en",
  },
  {
    id: "twitter",
    name: "Twitter/X",
    bestFor: "实时讨论、KOL观点、产品发布反响、行业热点",
    contentType: "community",
    langBias: "en",
  },
  {
    id: "zhihu",
    name: "知乎",
    bestFor: "深度分析、行业从业者观点、产品方案对比讨论、专业问答",
    contentType: "community",
    langBias: "zh",
  },
  {
    id: "weibo",
    name: "微博",
    bestFor: "中文实时热点、用户舆情、产品吐槽、KOL评价",
    contentType: "community",
    langBias: "zh",
  },
  {
    id: "bilibili",
    name: "B站",
    bestFor: "产品评测视频、技术教程、深度分析UP主内容",
    contentType: "community",
    langBias: "zh",
  },
  {
    id: "xiaohongshu",
    name: "小红书",
    bestFor: "用户体验分享、产品使用心得、C端用户真实反馈",
    contentType: "community",
    langBias: "zh",
  },
];

// ────────────────────────────────────────────
// 2. 角色配置
// ────────────────────────────────────────────

/** 角色策略配置 */
export interface RoleStrategy {
  /** 角色关键词（用于匹配用户输入的 role） */
  keywords: string[];
  /** 优先信息源 ID（按优先级排序） */
  preferredSources: SearchSource[];
  /** 弱化/降权的信息源 ID */
  deprioritizedSources: SearchSource[];
  /** 推荐的拆解维度 */
  dimensions: DimensionGuide[];
  /** 角色关注焦点描述（注入到 Decomposer Prompt） */
  focusDescription: string;
  /** 搜索词风格指导 */
  queryStyleGuide: string;
}

/** 维度指导 */
export interface DimensionGuide {
  /** 维度名称 */
  name: string;
  /** 描述 */
  description: string;
  /** 权重 1-10 */
  weight: number;
}

/**
 * 预置角色策略库
 */
const ROLE_STRATEGIES: RoleStrategy[] = [
  // ── 产品经理 ──
  {
    keywords: ["产品经理", "产品", "PM", "product manager", "product"],
    preferredSources: [
      "producthunt", "techcrunch", "36kr", "hackernews", "github",
      "youtube", "reddit", "zhihu", "google_news",
    ],
    deprioritizedSources: ["bloomberg", "bbc", "arxiv"],
    dimensions: [
      { name: "竞品产品能力", description: "竞品的具体功能、产品方案、用户体验设计", weight: 10 },
      { name: "产品方案设计", description: "行业内的产品解决方案、功能设计思路、交互模式", weight: 10 },
      { name: "用户需求与反馈", description: "用户痛点、需求变化、产品使用反馈、口碑评价", weight: 9 },
      { name: "技术能力演进", description: "新技术如何赋能产品能力、API/SDK 能力对比", weight: 8 },
      { name: "市场渗透与数据", description: "市场份额、用户量、活跃度等关键产品指标", weight: 7 },
      { name: "商业模式创新", description: "新的产品变现方式、定价策略、增长策略", weight: 6 },
    ],
    focusDescription: `作为产品经理，你应该重点关注：
- 竞品的具体产品功能和方案设计（而非宏观市场趋势）
- 用户体验和用户反馈（而非财务数据）
- 可借鉴的产品能力和解决方案（而非政策法规）
- 技术如何赋能产品（而非纯技术论文）
- 具体的产品指标和数据（而非泛泛的行业规模）`,
    queryStyleGuide: `搜索词应该是产品功能级别的具体描述，例如：
- "微信支付 刷掌支付 产品方案" 而非 "移动支付趋势"
- "Stripe payment link feature 2026" 而非 "fintech industry overview"
- "支付宝 碰一碰 NFC 功能" 而非 "第三方支付市场规模"
- "Product Hunt best payment tools" 而非 "payment industry report"`,
  },

  // ── 技术负责人/CTO ──
  {
    keywords: ["CTO", "技术负责人", "tech lead", "架构师", "技术", "engineer", "developer"],
    preferredSources: [
      "hackernews", "github", "arxiv", "techcrunch",
      "youtube", "reddit", "zhihu", "google_news",
    ],
    deprioritizedSources: ["bloomberg", "bbc", "xiaohongshu", "weibo"],
    dimensions: [
      { name: "技术架构方案", description: "业界主流技术方案、架构设计、技术选型", weight: 10 },
      { name: "开源生态", description: "开源项目、SDK、框架的发展和对比", weight: 9 },
      { name: "技术趋势", description: "新技术的落地实践、技术演进方向", weight: 9 },
      { name: "性能与安全", description: "性能优化方案、安全最佳实践、可靠性设计", weight: 8 },
      { name: "竞品技术实现", description: "竞品的技术架构、API 设计、技术博客", weight: 8 },
      { name: "人才与团队", description: "技术人才市场、团队组织方式", weight: 5 },
    ],
    focusDescription: `作为技术负责人，你应该重点关注：
- 技术架构和实现方案
- 开源项目和技术框架
- 性能、安全、可扩展性
- 竞品的技术博客和 API 设计
- 技术社区的讨论和评价`,
    queryStyleGuide: `搜索词应该是技术方案级别的，例如：
- "payment gateway API design patterns" 而非 "支付行业趋势"
- "Stripe vs Adyen API comparison" 而非 "支付公司融资"
- "real-time payment processing architecture" 而非 "实时支付市场规模"`,
  },

  // ── 投资分析师 ──
  {
    keywords: ["投资", "分析师", "investor", "VC", "投资人", "基金", "analyst"],
    preferredSources: [
      "bloomberg", "36kr", "google_news", "techcrunch",
      "hackernews", "twitter",
    ],
    deprioritizedSources: ["github", "arxiv", "bilibili", "xiaohongshu"],
    dimensions: [
      { name: "投融资动态", description: "融资、并购、IPO、估值变化", weight: 10 },
      { name: "财务与增长", description: "营收、利润、GMV、用户增长等关键财务指标", weight: 10 },
      { name: "竞争格局", description: "市场份额、竞品对比、行业集中度", weight: 9 },
      { name: "商业模式", description: "盈利模式、变现能力、单位经济模型", weight: 9 },
      { name: "政策风险", description: "监管政策、合规要求、政策风险", weight: 7 },
      { name: "市场规模", description: "TAM/SAM/SOM、增长率预测、渗透率", weight: 7 },
    ],
    focusDescription: `作为投资分析师，你应该重点关注：
- 投融资事件和估值变化
- 财务数据和增长指标
- 市场规模和竞争格局
- 商业模式和盈利能力`,
    queryStyleGuide: `搜索词应关注商业和财务层面：
- "微信支付 GMV 市场份额 2026" 而非 "微信支付产品功能"
- "Stripe valuation funding 2026" 而非 "Stripe API documentation"`,
  },

  // ── 运营/市场 ──
  {
    keywords: ["运营", "市场", "marketing", "growth", "增长", "运营经理"],
    preferredSources: [
      "google_news", "36kr", "zhihu", "weibo", "xiaohongshu",
      "reddit", "twitter", "techcrunch",
    ],
    deprioritizedSources: ["arxiv", "github", "bloomberg"],
    dimensions: [
      { name: "用户增长策略", description: "获客方式、增长黑客、用户裂变、运营活动", weight: 10 },
      { name: "用户行为与反馈", description: "用户画像、使用习惯、NPS、评价", weight: 10 },
      { name: "竞品运营动作", description: "竞品的运营活动、推广策略、品牌营销", weight: 9 },
      { name: "渠道与分发", description: "渠道布局、合作伙伴、分发策略", weight: 8 },
      { name: "内容与口碑", description: "社交媒体讨论、KOL评价、用户口碑", weight: 8 },
      { name: "市场数据", description: "市场份额、渗透率、用户量趋势", weight: 7 },
    ],
    focusDescription: `作为运营/市场人员，你应该重点关注：
- 用户增长策略和运营活动
- 用户反馈和社区口碑
- 竞品的运营动作和推广策略
- 渠道和分发策略`,
    queryStyleGuide: `搜索词应关注运营和市场层面：
- "微信支付 红包 运营活动 春节" 而非 "支付架构设计"
- "payment app user acquisition strategy" 而非 "payment API documentation"`,
  },
];

// ────────────────────────────────────────────
// 3. 策略匹配引擎
// ────────────────────────────────────────────

/** 策略结果 */
export interface StrategyResult {
  /** 匹配到的角色策略名称 */
  matchedRole: string | null;
  /** 推荐的信息源（按优先级排序） */
  recommendedSources: SourceMeta[];
  /** 推荐的拆解维度 */
  dimensions: DimensionGuide[];
  /** 角色关注焦点 */
  focusDescription: string;
  /** 搜索词风格指导 */
  queryStyleGuide: string;
  /** 信息源描述文本（注入 Decomposer Prompt） */
  sourceGuideText: string;
}

/**
 * 根据研究请求生成信息源策略
 */
export function getSourceStrategy(request: ResearchRequest): StrategyResult {
  const role = (request.role || "").toLowerCase();

  // 匹配角色策略
  const strategy = ROLE_STRATEGIES.find((s) =>
    s.keywords.some((kw) => role.includes(kw.toLowerCase()))
  );

  if (!strategy) {
    // 未匹配到角色，返回默认策略（全源、全维度）
    return getDefaultStrategy();
  }

  // 构建推荐源列表
  const recommendedSources: SourceMeta[] = [];
  const deprioritizedSet = new Set(strategy.deprioritizedSources);

  // 先加优先源
  for (const sourceId of strategy.preferredSources) {
    const meta = SOURCE_REGISTRY.find((s) => s.id === sourceId);
    if (meta) recommendedSources.push(meta);
  }

  // 再加其他源（但不包括被弱化的）
  for (const meta of SOURCE_REGISTRY) {
    if (
      !strategy.preferredSources.includes(meta.id) &&
      !deprioritizedSet.has(meta.id)
    ) {
      recommendedSources.push(meta);
    }
  }

  // 生成源描述文本
  const sourceGuideText = buildSourceGuideText(recommendedSources, strategy.deprioritizedSources);

  return {
    matchedRole: strategy.keywords[0],
    recommendedSources,
    dimensions: strategy.dimensions,
    focusDescription: strategy.focusDescription,
    queryStyleGuide: strategy.queryStyleGuide,
    sourceGuideText,
  };
}

/**
 * 默认策略（无角色时使用）
 */
function getDefaultStrategy(): StrategyResult {
  const defaultDimensions: DimensionGuide[] = [
    { name: "竞品/玩家动态", description: "主要参与者最近做了什么", weight: 8 },
    { name: "技术/产品维度", description: "新技术、新产品、新能力", weight: 8 },
    { name: "市场/用户维度", description: "用户行为变化、市场规模、渗透率", weight: 7 },
    { name: "政策/监管维度", description: "政策变化、合规要求", weight: 6 },
    { name: "趋势/未来维度", description: "行业方向、预测", weight: 6 },
    { name: "资本/投融资维度", description: "融资、并购、IPO", weight: 5 },
  ];

  const sourceGuideText = SOURCE_REGISTRY.map(
    (s) => `- ${s.id}: ${s.name} — ${s.bestFor}`
  ).join("\n");

  return {
    matchedRole: null,
    recommendedSources: SOURCE_REGISTRY,
    dimensions: defaultDimensions,
    focusDescription: "全面了解该主题的各个方面",
    queryStyleGuide: "搜索词要具体，避免搜泛泛的大词",
    sourceGuideText: `可用的 source 值及其适合搜索的内容:\n${sourceGuideText}`,
  };
}

/**
 * 构建源使用指南文本
 */
function buildSourceGuideText(
  recommended: SourceMeta[],
  deprioritized: SearchSource[]
): string {
  let text = "**推荐优先使用的信息源**（按优先级排序）:\n";
  recommended.forEach((s, i) => {
    text += `${i + 1}. ${s.id}: ${s.name} — ${s.bestFor}\n`;
  });

  if (deprioritized.length > 0) {
    text += `\n**以下信息源与当前角色关联度低，尽量少用**:\n`;
    deprioritized.forEach((id) => {
      const meta = SOURCE_REGISTRY.find((s) => s.id === id);
      if (meta) text += `- ${id}: ${meta.name} (${meta.bestFor})\n`;
    });
  }

  text += `\n**通用兜底**: web_search 适用于任何搜索\n`;
  return text;
}
