/**
 * Searcher — 多源搜索引擎
 *
 * 通过 opencli-rs 执行多源并行搜索。
 * 对于 Public 模式的源直接调用，Browser 模式的源需要 Chrome 开启。
 * 对 web_search 类型使用内置的 web fetch 作为 fallback。
 */

import type { SearchQuery, SearchResult, SearchSource } from "../core/types";

/** opencli-rs 二进制路径 */
function getOpencliPath(): string {
  return process.env.OPENCLI_PATH || `${process.env.HOME}/bin/opencli-rs`;
}

/** 源到 opencli-rs 命令的映射 */
const SOURCE_COMMANDS: Record<string, { site: string; command: string; publicMode: boolean; supportsLang: boolean }> = {
  // ── Public 模式源 ──
  google_news: { site: "google", command: "news", publicMode: true, supportsLang: true },
  hackernews: { site: "hackernews", command: "search", publicMode: true, supportsLang: false },
  arxiv: { site: "arxiv", command: "search", publicMode: true, supportsLang: false },
  wikipedia: { site: "wikipedia", command: "search", publicMode: true, supportsLang: false },
  bloomberg: { site: "bloomberg", command: "news", publicMode: true, supportsLang: false },
  bbc: { site: "bbc", command: "news", publicMode: true, supportsLang: false },
  // ── 产品分析类源（NEW）──
  producthunt: { site: "producthunt", command: "search", publicMode: true, supportsLang: false },
  techcrunch: { site: "techcrunch", command: "search", publicMode: true, supportsLang: false },
  "36kr": { site: "36kr", command: "search", publicMode: true, supportsLang: false },
  github: { site: "github", command: "search", publicMode: true, supportsLang: false },
  // ── 视频/多媒体类源 ──
  youtube: { site: "youtube", command: "search", publicMode: true, supportsLang: false },
  // ── Browser 模式源 ──
  reddit: { site: "reddit", command: "search", publicMode: false, supportsLang: false },
  twitter: { site: "twitter", command: "search", publicMode: false, supportsLang: false },
  zhihu: { site: "zhihu", command: "search", publicMode: false, supportsLang: false },
  weibo: { site: "weibo", command: "search", publicMode: false, supportsLang: false },
  bilibili: { site: "bilibili", command: "search", publicMode: false, supportsLang: false },
  xiaohongshu: { site: "xiaohongshu", command: "search", publicMode: false, supportsLang: false },
};

/**
 * 执行 opencli-rs 命令
 */
async function execOpencli(
  site: string,
  command: string,
  keyword: string,
  options: { limit?: number; lang?: string; format?: string; supportsLang?: boolean } = {}
): Promise<any[]> {
  const bin = getOpencliPath();
  const args = [site, command, keyword];

  if (options.limit) args.push("--limit", String(options.limit));
  if (options.lang && options.supportsLang) args.push("--lang", options.lang);
  args.push("--format", options.format || "json");

  try {
    const proc = Bun.spawn([bin, ...args], {
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, PATH: `${process.env.HOME}/bin:${process.env.PATH}` },
    });

    const stdout = await new Response(proc.stdout).text();
    const stderr = await new Response(proc.stderr).text();

    await proc.exited;

    if (proc.exitCode !== 0) {
      // 检查是否是浏览器模式未启动
      if (stdout.includes("Chrome is not running") || stderr.includes("Chrome is not running")) {
        return [];
      }
      console.error(`  ⚠️  opencli-rs ${site} ${command} 失败: ${stderr.trim()}`);
      return [];
    }

    // 解析 JSON 输出，去掉尾部的 Elapsed 行
    const jsonStr = stdout.replace(/\nElapsed:.*$/m, "").trim();
    if (!jsonStr) return [];

    try {
      const result = JSON.parse(jsonStr);
      return Array.isArray(result) ? result : [result];
    } catch {
      return [];
    }
  } catch (e: any) {
    console.error(`  ⚠️  执行 opencli-rs 失败: ${e.message}`);
    return [];
  }
}

/**
 * 通过 web_search fallback 搜索（使用 Google News 的公开模式）
 */
async function webSearchFallback(keyword: string, lang: string): Promise<SearchResult[]> {
  // 使用 google news 作为 fallback
  const results = await execOpencli("google", "news", keyword, {
    limit: 5,
    lang,
    supportsLang: true,
  });

  if (results.length > 0) {
    return results.map((r: any) => normalizeResult(r, keyword, "google_news"));
  }

  // 如果 google news 也不行（需要浏览器），使用 hackernews
  const hnResults = await execOpencli("hackernews", "search", keyword, { limit: 5 });
  return hnResults.map((r: any) => normalizeResult(r, keyword, "hackernews"));
}

/**
 * 标准化搜索结果
 */
function normalizeResult(raw: any, keyword: string, source: SearchSource): SearchResult {
  return {
    query: { keyword, source, dimension: "" },
    title: raw.title || raw.name || raw.headline || "无标题",
    url: raw.url || raw.link || raw.href || "",
    snippet: raw.snippet || raw.description || raw.summary || raw.content || "",
    author: raw.author || raw.source || raw.by || undefined,
    score: raw.score || raw.points || raw.relevance || undefined,
    sourceName: source,
    searchedAt: new Date().toISOString(),
  };
}

/**
 * 执行单个搜索查询
 */
async function executeQuery(query: SearchQuery): Promise<SearchResult[]> {
  const sourceConfig = SOURCE_COMMANDS[query.source];

  if (!sourceConfig) {
    // web_search fallback
    return await webSearchFallback(query.keyword, query.lang || "zh");
  }

  const results = await execOpencli(sourceConfig.site, sourceConfig.command, query.keyword, {
    limit: 8,
    lang: query.lang,
    supportsLang: sourceConfig.supportsLang,
  });

  if (results.length === 0 && !sourceConfig.publicMode) {
    // 浏览器模式不可用，fallback 到 web_search
    return await webSearchFallback(query.keyword, query.lang || "zh");
  }

  return results.map((r: any) => {
    const normalized = normalizeResult(r, query.keyword, query.source);
    normalized.query = query;
    return normalized;
  });
}

/**
 * 并行执行所有搜索查询
 */
export async function searchAll(
  queries: SearchQuery[],
  concurrency: number = 5,
  onProgress?: (completed: number, total: number, keyword: string) => void
): Promise<SearchResult[]> {
  const allResults: SearchResult[] = [];
  let completed = 0;

  // 分批并行执行
  for (let i = 0; i < queries.length; i += concurrency) {
    const batch = queries.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map(async (query) => {
        try {
          const results = await executeQuery(query);
          completed++;
          onProgress?.(completed, queries.length, query.keyword);
          return results;
        } catch (e: any) {
          completed++;
          onProgress?.(completed, queries.length, query.keyword);
          console.error(`  ❌ 搜索失败 [${query.keyword}]: ${e.message}`);
          return [];
        }
      })
    );
    allResults.push(...batchResults.flat());
  }

  // 去重：按 URL 去重
  const seen = new Set<string>();
  return allResults.filter((r) => {
    if (!r.url || seen.has(r.url)) return false;
    seen.add(r.url);
    return true;
  });
}
