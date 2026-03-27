/**
 * Reporter — 报告生成器
 *
 * 将搜索结果和分析洞察合成为一份结构化的 Markdown 研究报告。
 */

import type {
  ResearchRequest,
  ResearchReport,
  SearchRound,
  Insight,
} from "../core/types";
import { callLLM } from "../core/decomposer";

/**
 * 生成最终研究报告
 */
export async function generateReport(
  request: ResearchRequest,
  rounds: SearchRound[]
): Promise<ResearchReport> {
  // 收集所有洞察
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

  const prompt = `你是顶级行业研究分析师。基于以下搜索结果和分析洞察，生成一份专业的研究报告。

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

  try {
    const response = await callLLM(prompt);
    const parsed = extractJSON(response);

    return {
      request,
      rounds,
      executiveSummary: parsed.executiveSummary || "报告生成中出现问题",
      keyFindings: parsed.keyFindings || [],
      competitorMatrix: parsed.competitorMatrix || [],
      trends: parsed.trends || [],
      risksAndOpportunities: parsed.risksAndOpportunities || {
        risks: [],
        opportunities: [],
      },
      actionItems: parsed.actionItems || [],
      totalSearches: allResults.length,
      totalSources: new Set(allResults.map((r) => r.url).filter(Boolean)).size,
      generatedAt: new Date().toISOString(),
    };
  } catch (e: any) {
    console.error(`  ⚠️  报告生成失败: ${e.message}`);
    return {
      request,
      rounds,
      executiveSummary: "报告生成失败: " + e.message,
      keyFindings: [],
      trends: [],
      risksAndOpportunities: { risks: [], opportunities: [] },
      actionItems: [],
      totalSearches: allResults.length,
      totalSources: 0,
      generatedAt: new Date().toISOString(),
    };
  }
}

/**
 * 将报告渲染为 Markdown
 */
export function renderMarkdown(report: ResearchReport): string {
  const { request, rounds } = report;
  const now = new Date().toLocaleString("zh-CN");

  let md = `# 🔬 深度研究报告

> **主题**: ${request.topic}
> **目的**: ${request.purpose || "深入了解"}
> **角色**: ${request.role || "研究员"}
> **生成时间**: ${now}
> **搜索轮数**: ${rounds.length} | **总搜索**: ${report.totalSearches} | **有效来源**: ${report.totalSources}

---

## 📋 执行摘要

${report.executiveSummary}

---

## 🔍 关键发现

`;

  if (report.keyFindings.length > 0) {
    report.keyFindings
      .sort((a, b) => b.importance - a.importance)
      .forEach((finding, i) => {
        const stars = "⭐".repeat(finding.importance);
        md += `### ${i + 1}. ${finding.title} ${stars}\n\n`;
        md += `${finding.content}\n\n`;
        if (finding.sources?.length) {
          md += `> 来源: ${finding.sources.join(", ")}\n\n`;
        }
      });
  } else {
    md += "*暂无关键发现*\n\n";
  }

  // 竞品矩阵
  if (report.competitorMatrix && report.competitorMatrix.length > 0) {
    md += `---\n\n## 🏢 竞品矩阵\n\n`;
    md += `| 竞品 | 威胁等级 | 最新动态 | 备注 |\n`;
    md += `|------|----------|----------|------|\n`;
    report.competitorMatrix.forEach((c) => {
      const threat =
        c.threatLevel === "high" ? "🔴 高" : c.threatLevel === "medium" ? "🟡 中" : "🟢 低";
      md += `| ${c.name} | ${threat} | ${c.recentMoves.join("；")} | ${c.notes} |\n`;
    });
    md += "\n";
  }

  // 趋势分析
  if (report.trends.length > 0) {
    md += `---\n\n## 📈 趋势分析\n\n`;
    report.trends.forEach((t, i) => {
      md += `${i + 1}. ${t}\n`;
    });
    md += "\n";
  }

  // 风险与机会
  md += `---\n\n## ⚖️ 风险与机会\n\n`;
  if (report.risksAndOpportunities.risks.length > 0) {
    md += `### 风险\n`;
    report.risksAndOpportunities.risks.forEach((r) => {
      md += `- ⚠️ ${r}\n`;
    });
    md += "\n";
  }
  if (report.risksAndOpportunities.opportunities.length > 0) {
    md += `### 机会\n`;
    report.risksAndOpportunities.opportunities.forEach((o) => {
      md += `- 💡 ${o}\n`;
    });
    md += "\n";
  }

  // 行动建议
  if (report.actionItems.length > 0) {
    md += `---\n\n## ✅ 行动建议\n\n`;
    report.actionItems.forEach((a, i) => {
      md += `${i + 1}. ${a}\n`;
    });
    md += "\n";
  }

  // 搜索过程记录
  md += `---\n\n## 📊 搜索过程\n\n`;
  rounds.forEach((round) => {
    md += `### 第 ${round.round} 轮\n\n`;

    // 筛选统计
    if (round.filterStats) {
      const { filterStats } = round;
      md += `**信息筛选**: 搜索到 ${filterStats.totalInput} 条 → 角色视角筛选 → 保留 ${filterStats.acceptedCount} 条 (${filterStats.acceptRate}%)，舍弃 ${filterStats.rejectedCount} 条\n\n`;
    }

    md += `| 维度 | 搜索词 | 来源 | 结果数 |\n`;
    md += `|------|--------|------|--------|\n`;
    round.dimensions.forEach((dim) => {
      dim.queries.forEach((q) => {
        const count = round.results.filter((r) => r.query.keyword === q.keyword).length;
        md += `| ${dim.name} | ${q.keyword} | ${q.source} | ${count} |\n`;
      });
    });
    md += "\n";

    if (round.insights.length > 0) {
      md += `**本轮洞察** (${round.insights.length} 条):\n\n`;
      round.insights
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
        .slice(0, 5)
        .forEach((insight) => {
          md += `- **[${insight.relevanceScore}/10]** ${insight.soWhat}\n`;
        });
      md += "\n";
    }

    if (round.newLeads.length > 0) {
      md += `**发现的新线索**: ${round.newLeads.join("、")}\n\n`;
    }
  });

  // 来源列表
  const allResults = rounds.flatMap((r) => r.results).filter((r) => r.url);
  if (allResults.length > 0) {
    md += `---\n\n## 📚 所有来源\n\n`;
    const bySource = new Map<string, typeof allResults>();
    allResults.forEach((r) => {
      const key = r.sourceName;
      if (!bySource.has(key)) bySource.set(key, []);
      bySource.get(key)!.push(r);
    });
    bySource.forEach((results, source) => {
      md += `### ${source}\n\n`;
      results.forEach((r) => {
        md += `- [${r.title}](${r.url})${r.author ? ` — ${r.author}` : ""}\n`;
      });
      md += "\n";
    });
  }

  return md;
}

/**
 * 生成搜索日志
 */
export function renderSearchLog(rounds: SearchRound[]): string {
  let log = `# 搜索日志\n\n生成时间: ${new Date().toLocaleString("zh-CN")}\n\n`;

  rounds.forEach((round) => {
    log += `## 第 ${round.round} 轮\n\n`;
    round.results.forEach((r) => {
      log += `- **${r.title}**\n`;
      log += `  - 搜索词: ${r.query.keyword}\n`;
      log += `  - 来源: ${r.sourceName}\n`;
      log += `  - URL: ${r.url}\n`;
      log += `  - 摘要: ${r.snippet?.substring(0, 200) || "(无)"}\n\n`;
    });
  });

  return log;
}

function extractJSON(text: string): any {
  try { return JSON.parse(text); } catch {}
  const m = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (m) try { return JSON.parse(m[1].trim()); } catch {}
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s !== -1 && e > s) try { return JSON.parse(text.substring(s, e + 1)); } catch {}
  return {};
}
