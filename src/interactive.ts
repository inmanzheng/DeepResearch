/**
 * DeepResearch 交互模式
 *
 * 直接在 CodeBuddy 环境中运行，不需要外部 API Key。
 * 用法: 由 CodeBuddy 直接调用，传入主题和参数。
 */

import type { ResearchRequest, SearchRound, SearchDimension, SearchQuery } from "./core/types";
import { searchAll } from "./searcher/index";
import { renderMarkdown, renderSearchLog } from "./reporter/index";

/**
 * 导出给 CodeBuddy 调用的接口
 * 返回搜索结果，由 CodeBuddy 的 LLM 做分析
 */
export async function executeSearch(queries: SearchQuery[]): Promise<string> {
  const results = await searchAll(queries, 5, (done, total, kw) => {
    console.log(`  [${done}/${total}] ${kw}`);
  });

  return JSON.stringify(
    results.map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.snippet,
      source: r.sourceName,
      keyword: r.query.keyword,
    })),
    null,
    2
  );
}

/**
 * 保存报告文件
 */
export async function saveResearchFiles(
  topic: string,
  reportMd: string,
  searchLog: string,
  rawData: string
): Promise<string> {
  const { mkdir } = await import("fs/promises");

  const date = new Date().toISOString().split("T")[0];
  const slug = topic
    .replace(/[^\w\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 40);
  const outputDir = `research/topics/${date}-${slug}`;

  await mkdir(outputDir, { recursive: true });
  await mkdir(`${outputDir}/sources`, { recursive: true });

  await Bun.write(`${outputDir}/report.md`, reportMd);
  await Bun.write(`${outputDir}/search-log.md`, searchLog);
  await Bun.write(`${outputDir}/raw-data.json`, rawData);

  return outputDir;
}
