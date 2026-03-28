/**
 * Feed Service — 信息流服务层
 *
 * 管理搜索策略配置和信息流条目：
 * 1. 策略配置读写（JSON 文件 IO）
 * 2. 信息流条目管理（增量合并 / 去重 / 分页查询 / 用户标记）
 * 3. 统计信息计算
 */

import { readFile, writeFile, mkdir } from "fs/promises";
import { join, resolve } from "path";
import type {
  SearchStrategy,
  FeedItem,
  FeedQueryParams,
  FeedListResponse,
  FeedImportResult,
  FeedFilterConfig,
  FeedStats,
  UserMark,
  SearchDimension,
  SearchSource,
} from "../../core/types";

const FEED_DIR = resolve(import.meta.dir, "../../../research/feed");
const STRATEGY_FILE = join(FEED_DIR, "strategy.json");
const FEED_ITEMS_FILE = join(FEED_DIR, "feed-items.json");

/** 确保 feed 目录存在 */
async function ensureFeedDir(): Promise<void> {
  await mkdir(FEED_DIR, { recursive: true });
}

// ────────────────────────────────────────────
// 策略配置管理
// ────────────────────────────────────────────

/** 默认搜索策略 */
function getDefaultStrategy(): SearchStrategy {
  return {
    roleName: "产品经理",
    roleDescription:
      "我是微信支付的产品经理，核心职责是提升线上支付的行业占比。我不需要宏观市场数据，我需要的是：谁做了什么新产品/新功能？能不能用到微信支付上？AI 有什么新能力突破？能不能和支付场景结合？哪个垂直行业出现了新的支付痛点？微信支付能不能切进去？",
    dimensions: [
      {
        name: "全球支付产品创新",
        description: "找对标/找灵感：全球支付产品的新功能、新产品发布",
        queries: [
          { keyword: "payment product launch 2026", source: "google_news", dimension: "全球支付产品创新" },
          { keyword: "fintech new feature 2026", source: "techcrunch", dimension: "全球支付产品创新" },
          { keyword: "Stripe OR Square OR PayPal new product", source: "google_news", dimension: "全球支付产品创新" },
        ],
      },
      {
        name: "AI × 支付交叉创新",
        description: "AI 新能力与支付/金融场景的结合点",
        queries: [
          { keyword: "AI payment solution 2026", source: "google_news", dimension: "AI × 支付交叉创新" },
          { keyword: "AI agent payment checkout", source: "hackernews", dimension: "AI × 支付交叉创新" },
          { keyword: "大模型 支付 应用场景", source: "zhihu", dimension: "AI × 支付交叉创新" },
        ],
      },
      {
        name: "Product Hunt / 科技新品",
        description: "发现潜力产品和创业公司",
        queries: [
          { keyword: "payment OR checkout OR fintech", source: "producthunt", dimension: "Product Hunt / 科技新品" },
          { keyword: "AI payment OR billing", source: "producthunt", dimension: "Product Hunt / 科技新品" },
          { keyword: "payment startup funding 2026", source: "techcrunch", dimension: "Product Hunt / 科技新品" },
        ],
      },
      {
        name: "小程序/商家生态",
        description: "小程序支付和商家数字化产品动态",
        queries: [
          { keyword: "小程序 支付 新功能 2026", source: "36kr", dimension: "小程序/商家生态" },
          { keyword: "商家 收银 数字化 新产品", source: "zhihu", dimension: "小程序/商家生态" },
          { keyword: "SaaS 支付 能力升级", source: "36kr", dimension: "小程序/商家生态" },
        ],
      },
      {
        name: "跨行业支付场景",
        description: "嵌入式支付、无感支付等新场景突破",
        queries: [
          { keyword: "embedded payment new use case", source: "google_news", dimension: "跨行业支付场景" },
          { keyword: "invisible payment frictionless checkout", source: "hackernews", dimension: "跨行业支付场景" },
          { keyword: "支付 新场景 创新案例", source: "36kr", dimension: "跨行业支付场景" },
        ],
      },
    ],
    enabledSources: [
      "google_news",
      "hackernews",
      "producthunt",
      "techcrunch",
      "36kr",
      "zhihu",
      "github",
      "reddit",
    ],
    rssFeeds: [
      { name: "TechCrunch Fintech", url: "https://techcrunch.com/category/fintech/feed/", category: "fintech" },
      { name: "Product Hunt", url: "https://www.producthunt.com/feed", category: "products" },
      { name: "Hacker News", url: "https://news.ycombinator.com/rss", category: "tech" },
      { name: "36氪", url: "https://36kr.com/feed", category: "china-tech" },
    ],
    filterConfig: {
      minRelevanceScore: 5,
      minInnovationScore: 5,
    },
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
}

/** 读取搜索策略配置 */
export async function getStrategy(): Promise<SearchStrategy> {
  await ensureFeedDir();
  const raw = await readFile(STRATEGY_FILE, "utf-8").catch(() => null);
  if (!raw) {
    const defaultStrategy = getDefaultStrategy();
    await writeFile(STRATEGY_FILE, JSON.stringify(defaultStrategy, null, 2), "utf-8");
    return defaultStrategy;
  }
  return JSON.parse(raw) as SearchStrategy;
}

/** 更新搜索策略配置 */
export async function updateStrategy(updates: Partial<SearchStrategy>): Promise<SearchStrategy> {
  const current = await getStrategy();
  const updated: SearchStrategy = {
    ...current,
    ...updates,
    updatedAt: new Date().toISOString(),
    // 保留创建时间不变
    createdAt: current.createdAt,
  };
  await ensureFeedDir();
  await writeFile(STRATEGY_FILE, JSON.stringify(updated, null, 2), "utf-8");
  return updated;
}

// ────────────────────────────────────────────
// 信息流条目管理
// ────────────────────────────────────────────

/** 读取所有信息流条目 */
async function readAllFeedItems(): Promise<FeedItem[]> {
  await ensureFeedDir();
  const raw = await readFile(FEED_ITEMS_FILE, "utf-8").catch(() => null);
  if (!raw) return [];
  return JSON.parse(raw) as FeedItem[];
}

/** 写入所有信息流条目 */
async function writeAllFeedItems(items: FeedItem[]): Promise<void> {
  await ensureFeedDir();
  await writeFile(FEED_ITEMS_FILE, JSON.stringify(items, null, 2), "utf-8");
}

/** 查询信息流列表（分页 + 筛选 + 排序） */
export async function queryFeedItems(params: FeedQueryParams = {}): Promise<FeedListResponse> {
  const {
    page = 1,
    pageSize = 50,
    sortBy = "importedAt",
    sortOrder = "desc",
    dimension,
    source,
    userMark,
    keyword,
    batchId,
  } = params;

  let items = await readAllFeedItems();

  // 筛选
  if (dimension) {
    items = items.filter((item) => item.dimension === dimension);
  }
  if (source) {
    items = items.filter((item) => item.sourceName === source);
  }
  if (userMark !== undefined && userMark !== null) {
    items = items.filter((item) => item.userMark === userMark);
  }
  if (keyword) {
    const kw = keyword.toLowerCase();
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(kw) ||
        item.snippet.toLowerCase().includes(kw) ||
        (item.productIdea && item.productIdea.toLowerCase().includes(kw)) ||
        (item.prdTitle && item.prdTitle.toLowerCase().includes(kw))
    );
  }
  if (batchId) {
    items = items.filter((item) => item.batchId === batchId);
  }

  // 排序
  items.sort((a, b) => {
    let cmp = 0;
    if (sortBy === "relevanceScore") cmp = a.relevanceScore - b.relevanceScore;
    else if (sortBy === "innovationScore") cmp = a.innovationScore - b.innovationScore;
    else cmp = new Date(a.importedAt).getTime() - new Date(b.importedAt).getTime();
    return sortOrder === "desc" ? -cmp : cmp;
  });

  const total = items.length;
  const totalPages = Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const paged = items.slice(start, start + pageSize);

  return { items: paged, total, page, pageSize, totalPages };
}

/** 导入搜索结果到信息流（增量合并 + URL 去重） */
export async function importFeedItems(newItems: FeedItem[]): Promise<FeedImportResult> {
  const existing = await readAllFeedItems();
  const existingUrls = new Set(existing.map((item) => item.url));

  const batchId = `batch-${Date.now()}`;
  const importedAt = new Date().toISOString();
  let importedCount = 0;
  let skippedCount = 0;

  for (const item of newItems) {
    if (existingUrls.has(item.url)) {
      skippedCount++;
      continue;
    }
    existing.push({
      ...item,
      batchId,
      importedAt,
      userMark: null,
    });
    existingUrls.add(item.url);
    importedCount++;
  }

  await writeAllFeedItems(existing);

  return { batchId, importedCount, skippedCount, importedAt };
}

/** 标记信息流条目 */
export async function markFeedItem(itemId: string, mark: UserMark): Promise<FeedItem | null> {
  const items = await readAllFeedItems();
  const item = items.find((i) => i.id === itemId);
  if (!item) return null;

  item.userMark = mark;
  await writeAllFeedItems(items);
  return item;
}

/** 批量标记信息流条目 */
export async function batchMarkFeedItems(
  itemIds: string[],
  mark: UserMark
): Promise<{ updated: number }> {
  const items = await readAllFeedItems();
  const idSet = new Set(itemIds);
  let updated = 0;

  for (const item of items) {
    if (idSet.has(item.id)) {
      item.userMark = mark;
      updated++;
    }
  }

  await writeAllFeedItems(items);
  return { updated };
}

/** 获取信息流统计 */
export async function getFeedStats(): Promise<FeedStats> {
  const items = await readAllFeedItems();
  const batches = new Set(items.map((i) => i.batchId));
  const sortedByImport = [...items].sort(
    (a, b) => new Date(b.importedAt).getTime() - new Date(a.importedAt).getTime()
  );

  return {
    totalItems: items.length,
    highValueCount: items.filter(
      (i) => i.relevanceScore >= 8 || i.innovationScore >= 8
    ).length,
    valuableCount: items.filter((i) => i.userMark === "valuable").length,
    irrelevantCount: items.filter((i) => i.userMark === "irrelevant").length,
    batchCount: batches.size,
    lastImportAt: sortedByImport[0]?.importedAt,
  };
}

/** 获取用户标记过的条目（用于生成反馈 Prompt） */
export async function getMarkedItems(): Promise<{
  valuable: FeedItem[];
  irrelevant: FeedItem[];
}> {
  const items = await readAllFeedItems();
  return {
    valuable: items.filter((i) => i.userMark === "valuable"),
    irrelevant: items.filter((i) => i.userMark === "irrelevant"),
  };
}

/** 根据 ID 列表获取条目（用于深入研究桥接） */
export async function getFeedItemsByIds(ids: string[]): Promise<FeedItem[]> {
  const items = await readAllFeedItems();
  const idSet = new Set(ids);
  return items.filter((i) => idSet.has(i.id));
}

/** 获取所有唯一维度名称（用于筛选下拉） */
export async function getUniqueDimensions(): Promise<string[]> {
  const items = await readAllFeedItems();
  return [...new Set(items.map((i) => i.dimension))];
}

/** 获取所有唯一来源名称（用于筛选下拉） */
export async function getUniqueSources(): Promise<string[]> {
  const items = await readAllFeedItems();
  return [...new Set(items.map((i) => i.sourceName))];
}
