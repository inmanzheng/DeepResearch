/**
 * Analyzer — 分析引擎（v2 — 深度分析）
 *
 * 对搜索结果进行相关性评估、"So What" 分析、关键事实提取、新线索发现。
 * v2 升级：
 *   - 利用 Content Fetcher 提供的 fullContent 进行全文深度分析
 *   - 新增产品细节提取：功能列表、截图、视频、定价、用户反馈
 *   - 自动继承 SearchResult 上已提取的 images/videos 资源
 */

import type { ResearchRequest, SearchResult, Insight } from "../core/types";
import { callLLM } from "../core/decomposer";

/**
 * 分析一批搜索结果，提取洞察（v2 — 支持全文深度分析）
 */
export async function analyzeResults(
  request: ResearchRequest,
  results: SearchResult[]
): Promise<Insight[]> {
  if (results.length === 0) return [];

  // 检查是否有全文内容可用（Content Fetcher 阶段提供）
  const hasFullContent = results.some((r) => r.fullContent);

  // 将搜索结果格式化为 LLM 可读的文本
  const resultsText = results
    .map((r, i) => {
      let text = `[${i + 1}] ${r.title}
来源: ${r.sourceName} | 搜索词: ${r.query.keyword}
URL: ${r.url}
摘要: ${r.snippet || "(无摘要)"}
${r.author ? `作者: ${r.author}` : ""}`;

      // 如果有全文内容，附加到分析材料中
      if (r.fullContent) {
        // 截取前 3000 字符供分析（在 Content Fetcher 已截断的基础上再限制）
        const contentPreview = r.fullContent.substring(0, 3000);
        text += `\n\n--- 全文内容（前 3000 字） ---\n${contentPreview}`;
      }

      // 附加已提取的多媒体资源
      if (r.images && r.images.length > 0) {
        text += `\n图片资源: ${r.images.slice(0, 5).join(", ")}`;
      }
      if (r.videos && r.videos.length > 0) {
        text += `\n视频资源: ${r.videos.join(", ")}`;
      }

      return text;
    })
    .join("\n\n" + "═".repeat(40) + "\n\n");

  // 根据是否有全文内容，使用不同的分析 Prompt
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

  const prompt = `你是顶级行业研究分析师${hasFullContent ? "，且擅长从产品全文中提取微观细节" : ""}。分析以下搜索结果，提取对研究目标有价值的洞察。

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

  try {
    const response = await callLLM(prompt);
    const parsed = extractJSON(response);

    if (!parsed.insights || !Array.isArray(parsed.insights)) {
      return [];
    }

    return parsed.insights
      .filter((i: any) => i.relevanceScore >= 5)
      .map((i: any) => {
        const sourceResult = results[i.sourceIndex - 1] || results[0];
        const insight: Insight = {
          source: sourceResult,
          relevanceScore: i.relevanceScore,
          soWhat: i.soWhat || "",
          keyFacts: i.keyFacts || [],
          newLeads: i.newLeads || [],
        };

        // 填充产品细节字段
        if (i.features) insight.features = i.features;
        if (i.pricing) insight.pricing = i.pricing;

        // 合并图片：LLM 分析提取的 + Content Fetcher 已提取的
        const allImages = [
          ...(sourceResult.images || []),
        ];
        if (allImages.length > 0) insight.images = [...new Set(allImages)];

        // 合并视频
        const allVideos = [
          ...(sourceResult.videos || []),
        ];
        if (allVideos.length > 0) insight.videos = [...new Set(allVideos)];

        // 产品细节
        if (i.productDetails) {
          insight.productDetails = {
            name: i.productDetails.name,
            tagline: i.productDetails.tagline,
            coreFeatures: i.productDetails.coreFeatures,
            targetAudience: i.productDetails.targetAudience,
            techStack: i.productDetails.techStack,
            userFeedback: i.productDetails.userFeedback,
          };
        }

        return insight;
      });
  } catch (e: any) {
    console.error(`  ⚠️  分析失败: ${e.message}`);
    return [];
  }
}

function extractJSON(text: string): any {
  try {
    return JSON.parse(text);
  } catch {}

  const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {}
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    try {
      return JSON.parse(text.substring(start, end + 1));
    } catch {}
  }

  return { insights: [] };
}
