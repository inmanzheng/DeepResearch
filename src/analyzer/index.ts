/**
 * Analyzer — 分析引擎
 *
 * 对搜索结果进行相关性评估、"So What" 分析、关键事实提取、新线索发现。
 */

import type { ResearchRequest, SearchResult, Insight } from "../core/types";
import { callLLM } from "../core/decomposer";

/**
 * 分析一批搜索结果，提取洞察
 */
export async function analyzeResults(
  request: ResearchRequest,
  results: SearchResult[]
): Promise<Insight[]> {
  if (results.length === 0) return [];

  // 将搜索结果格式化为 LLM 可读的文本
  const resultsText = results
    .map((r, i) => {
      return `[${i + 1}] ${r.title}
来源: ${r.sourceName} | 搜索词: ${r.query.keyword}
URL: ${r.url}
摘要: ${r.snippet || "(无摘要)"}
${r.author ? `作者: ${r.author}` : ""}`;
    })
    .join("\n\n---\n\n");

  const prompt = `你是顶级行业研究分析师。分析以下搜索结果，提取对研究目标有价值的洞察。

## 研究背景
- **主题**: ${request.topic}
- **目的**: ${request.purpose || "深入了解"}
- **角色**: ${request.role || "研究员"}

## 搜索结果 (共 ${results.length} 条)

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
      "newLeads": ["可以进一步搜索的方向"]
    }
  ]
}

- relevanceScore: 0-10，只保留 ≥ 5 的结果
- soWhat: 用一句话说明这条信息对"${request.purpose || request.topic}"的意义
- keyFacts: 提取 1-3 个关键事实
- newLeads: 如果这条结果暴露了新的值得追踪的方向，写出来（可以为空数组）

只输出 JSON，不要其他文字。`;

  try {
    const response = await callLLM(prompt);
    const parsed = extractJSON(response);

    if (!parsed.insights || !Array.isArray(parsed.insights)) {
      return [];
    }

    return parsed.insights
      .filter((i: any) => i.relevanceScore >= 5)
      .map((i: any) => ({
        source: results[i.sourceIndex - 1] || results[0],
        relevanceScore: i.relevanceScore,
        soWhat: i.soWhat || "",
        keyFacts: i.keyFacts || [],
        newLeads: i.newLeads || [],
      }));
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
