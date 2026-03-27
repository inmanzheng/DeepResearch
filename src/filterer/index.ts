/**
 * Filterer — 角色视角信息筛选器
 *
 * 在 Searcher 和 Analyzer 之间新增的筛选环节。
 * 核心逻辑：基于用户角色（如产品经理）判断每条搜索结果是否在该角色的
 * 关注范围和权限内。不相关的信息直接舍弃，并记录舍弃原因。
 *
 * 例如：
 * - 角色是「产品经理」→ 保留产品能力、功能方案、用户体验相关
 *   → 舍弃纯财务报表、人事变动、政策法规（非产品视角）
 * - 角色是「投资分析师」→ 保留融资、估值、财务数据
 *   → 舍弃产品功能细节
 */

import type { ResearchRequest, SearchResult } from "../core/types";
import { callLLM } from "../core/decomposer";

/** 筛选结果 */
export interface FilterResult {
  /** 通过筛选的搜索结果 */
  accepted: SearchResult[];
  /** 被舍弃的搜索结果及原因 */
  rejected: RejectedItem[];
  /** 筛选统计 */
  stats: FilterStats;
}

/** 被舍弃的条目 */
export interface RejectedItem {
  /** 原始搜索结果 */
  result: SearchResult;
  /** 舍弃原因 */
  reason: string;
}

/** 筛选统计 */
export interface FilterStats {
  /** 输入总数 */
  totalInput: number;
  /** 通过筛选数 */
  acceptedCount: number;
  /** 舍弃数 */
  rejectedCount: number;
  /** 通过率 */
  acceptRate: number;
}

/**
 * 基于角色视角筛选搜索结果
 *
 * @param request 研究请求（包含主题、目的、角色）
 * @param results 搜索结果列表
 * @returns 筛选结果（通过 + 舍弃 + 统计）
 */
export async function filterByRole(
  request: ResearchRequest,
  results: SearchResult[]
): Promise<FilterResult> {
  if (results.length === 0) {
    return {
      accepted: [],
      rejected: [],
      stats: { totalInput: 0, acceptedCount: 0, rejectedCount: 0, acceptRate: 0 },
    };
  }

  // 如果没有设置角色，跳过筛选，全部通过
  if (!request.role) {
    return {
      accepted: results,
      rejected: [],
      stats: {
        totalInput: results.length,
        acceptedCount: results.length,
        rejectedCount: 0,
        acceptRate: 100,
      },
    };
  }

  // 分批处理，每批最多 15 条（避免 prompt 过长）
  const BATCH_SIZE = 15;
  const allAccepted: SearchResult[] = [];
  const allRejected: RejectedItem[] = [];

  for (let i = 0; i < results.length; i += BATCH_SIZE) {
    const batch = results.slice(i, i + BATCH_SIZE);
    const { accepted, rejected } = await filterBatch(request, batch);
    allAccepted.push(...accepted);
    allRejected.push(...rejected);
  }

  const stats: FilterStats = {
    totalInput: results.length,
    acceptedCount: allAccepted.length,
    rejectedCount: allRejected.length,
    acceptRate: Math.round((allAccepted.length / results.length) * 100),
  };

  return { accepted: allAccepted, rejected: allRejected, stats };
}

/**
 * 对一批搜索结果进行筛选
 */
async function filterBatch(
  request: ResearchRequest,
  results: SearchResult[]
): Promise<{ accepted: SearchResult[]; rejected: RejectedItem[] }> {
  const resultsText = results
    .map((r, i) => {
      return `[${i + 1}] ${r.title}
来源: ${r.sourceName} | 搜索词: ${r.query.keyword}
URL: ${r.url}
摘要: ${r.snippet || "(无摘要)"}`;
    })
    .join("\n\n---\n\n");

  const prompt = buildFilterPrompt(request, resultsText, results.length);

  try {
    const response = await callLLM(prompt);
    const parsed = extractJSON(response);

    if (!parsed.results || !Array.isArray(parsed.results)) {
      // 解析失败时全部保留（保守策略）
      console.warn("  ⚠️  筛选结果解析失败，保留所有结果");
      return { accepted: results, rejected: [] };
    }

    const accepted: SearchResult[] = [];
    const rejected: RejectedItem[] = [];

    for (const item of parsed.results) {
      const index = item.index - 1;
      if (index < 0 || index >= results.length) continue;

      if (item.keep) {
        accepted.push(results[index]);
      } else {
        rejected.push({
          result: results[index],
          reason: item.reason || "不在角色关注范围内",
        });
      }
    }

    // 如果有遗漏的条目，默认保留
    const processed = new Set(parsed.results.map((r: any) => r.index - 1));
    results.forEach((r, i) => {
      if (!processed.has(i)) {
        accepted.push(r);
      }
    });

    return { accepted, rejected };
  } catch (e: any) {
    console.error(`  ⚠️  筛选失败: ${e.message}，保留所有结果`);
    return { accepted: results, rejected: [] };
  }
}

/**
 * 构建角色视角筛选 Prompt
 */
function buildFilterPrompt(
  request: ResearchRequest,
  resultsText: string,
  count: number
): string {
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

/**
 * 从 LLM 响应中提取 JSON
 */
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

  return { results: [] };
}
