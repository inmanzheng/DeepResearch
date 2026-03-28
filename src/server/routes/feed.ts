/**
 * Feed Routes — 信息流 API 路由
 *
 * 端点：
 *   GET    /strategy             → 获取搜索策略配置
 *   PUT    /strategy             → 更新搜索策略配置
 *   GET    /items                → 信息流列表（分页+筛选+排序）
 *   GET    /stats                → 信息流统计
 *   GET    /filters              → 获取可用的筛选选项（维度/来源）
 *   POST   /import               → 导入搜索结果到信息流
 *   POST   /items/:id/mark       → 标记单条条目
 *   POST   /items/batch-mark     → 批量标记条目
 *   POST   /generate-search-prompt   → 生成搜索 Prompt
 *   POST   /generate-feedback-prompt → 生成反馈优化 Prompt
 *   POST   /import-feedback      → 导入反馈结果（更新策略）
 *   POST   /deep-dive            → 生成深入研究 Prompt（单条情报）
 *   GET    /deep-dives           → 获取深入研究列表
 *   GET    /deep-dive/:diveId    → 获取深入研究详情
 *   GET    /deep-dive/:diveId/report → 获取深入研究 HTML 报告
 */

import { Hono } from "hono";
import type { FeedQueryParams, UserMark, FeedItem } from "../../core/types";
import {
  getStrategy,
  updateStrategy,
  queryFeedItems,
  importFeedItems,
  markFeedItem,
  batchMarkFeedItems,
  getFeedStats,
  getMarkedItems,
  getFeedItemsByIds,
  getUniqueDimensions,
  getUniqueSources,
} from "../services/feed-service";
import {
  generateDeepDivePrompt,
  createPendingDeepDive,
  getDeepDiveIndex,
  getDeepDiveDetail,
  getDeepDiveReport,
} from "../services/feed-deep-dive-service";
import { buildFeedSearchPrompt, buildFeedFeedbackPrompt } from "../../core/prompt-builder";
import {
  validateFeedSearchResult,
  validateFeedFeedbackResult,
} from "../../core/result-validator";
import { resolve } from "path";

const feed = new Hono();

// ─── 策略配置 ───

/** 获取搜索策略配置 */
feed.get("/strategy", async (c) => {
  const strategy = await getStrategy();
  return c.json(strategy);
});

/** 更新搜索策略配置 */
feed.put("/strategy", async (c) => {
  const body = await c.req.json();
  const updated = await updateStrategy(body);
  return c.json(updated);
});

// ─── 信息流列表 ───

/** 信息流列表（分页+筛选+排序） */
feed.get("/items", async (c) => {
  const params: FeedQueryParams = {
    page: parseInt(c.req.query("page") || "1"),
    pageSize: parseInt(c.req.query("pageSize") || "50"),
    sortBy: (c.req.query("sortBy") as FeedQueryParams["sortBy"]) || "importedAt",
    sortOrder: (c.req.query("sortOrder") as FeedQueryParams["sortOrder"]) || "desc",
    dimension: c.req.query("dimension") || undefined,
    source: c.req.query("source") || undefined,
    userMark: c.req.query("userMark") as UserMark | undefined,
    keyword: c.req.query("keyword") || undefined,
    batchId: c.req.query("batchId") || undefined,
  };
  const result = await queryFeedItems(params);
  return c.json(result);
});

/** 信息流统计 */
feed.get("/stats", async (c) => {
  const stats = await getFeedStats();
  return c.json(stats);
});

/** 获取可用的筛选选项 */
feed.get("/filters", async (c) => {
  const [dimensions, sources] = await Promise.all([
    getUniqueDimensions(),
    getUniqueSources(),
  ]);
  return c.json({ dimensions, sources });
});

// ─── 导入 ───

/** 导入搜索结果到信息流 */
feed.post("/import", async (c) => {
  const body = await c.req.json();

  // 支持两种格式：直接 items 数组或 JSON 文本
  let items: FeedItem[];
  if (typeof body.text === "string") {
    // JSON 文本格式 — 先校验
    const validation = validateFeedSearchResult(body.text);
    if (!validation.valid) {
      return c.json({ error: "校验失败", details: validation.errors, warnings: validation.warnings }, 400);
    }
    items = (validation.data?.data as any)?.items || [];
  } else if (Array.isArray(body.items)) {
    items = body.items;
  } else if (body.items && typeof body === "object") {
    // 可能是完整的搜索结果格式 { items: [...] }
    items = body.items;
  } else {
    return c.json({ error: "请提供 items 数组或 text（JSON 文本）" }, 400);
  }

  const result = await importFeedItems(items);
  return c.json(result);
});

// ─── 标记 ───

/** 标记单条条目 */
feed.post("/items/:id/mark", async (c) => {
  const id = c.req.param("id");
  const { mark } = await c.req.json();
  if (!["valuable", "irrelevant", null].includes(mark)) {
    return c.json({ error: "mark 值无效，应为 valuable / irrelevant / null" }, 400);
  }
  const item = await markFeedItem(id, mark);
  if (!item) {
    return c.json({ error: "条目不存在" }, 404);
  }
  return c.json(item);
});

/** 批量标记条目 */
feed.post("/items/batch-mark", async (c) => {
  const { ids, mark } = await c.req.json();
  if (!Array.isArray(ids) || ids.length === 0) {
    return c.json({ error: "ids 必须是非空数组" }, 400);
  }
  if (!["valuable", "irrelevant", null].includes(mark)) {
    return c.json({ error: "mark 值无效" }, 400);
  }
  const result = await batchMarkFeedItems(ids, mark);
  return c.json(result);
});

// ─── Prompt 生成 ───

/** 生成搜索 Prompt */
feed.post("/generate-search-prompt", async (c) => {
  const strategy = await getStrategy();
  const prompt = buildFeedSearchPrompt(strategy);
  return c.json({
    prompt,
    strategy: {
      roleName: strategy.roleName,
      dimensions: strategy.dimensions.length,
      queries: strategy.dimensions.flatMap((d) => d.queries).length,
      sources: strategy.enabledSources.length,
    },
  });
});

/** 生成反馈优化 Prompt */
feed.post("/generate-feedback-prompt", async (c) => {
  const strategy = await getStrategy();
  const { valuable, irrelevant } = await getMarkedItems();

  if (valuable.length === 0 && irrelevant.length === 0) {
    return c.json({ error: "请先在信息流中标记一些结果（有价值/无关），再生成反馈 Prompt" }, 400);
  }

  const prompt = buildFeedFeedbackPrompt(strategy, valuable, irrelevant);
  return c.json({
    prompt,
    stats: {
      valuableCount: valuable.length,
      irrelevantCount: irrelevant.length,
    },
  });
});

/** 导入反馈结果（更新搜索策略） */
feed.post("/import-feedback", async (c) => {
  const body = await c.req.json();

  let text: string;
  if (typeof body.text === "string") {
    text = body.text;
  } else if (typeof body === "string") {
    text = body;
  } else {
    text = JSON.stringify(body);
  }

  const validation = validateFeedFeedbackResult(text);
  if (!validation.valid) {
    return c.json({ error: "校验失败", details: validation.errors, warnings: validation.warnings }, 400);
  }

  const resultData = validation.data?.data as any;
  if (!resultData?.dimensions) {
    return c.json({ error: "反馈结果中缺少 dimensions" }, 400);
  }

  // 更新策略中的搜索维度
  const updated = await updateStrategy({
    dimensions: resultData.dimensions,
  });

  return c.json({
    strategy: updated,
    changes: resultData.changes || [],
  });
});

// ─── 深入研究 ───

const PROJECT_ROOT = resolve(import.meta.dir, "../../..");

/** 生成深入研究 Prompt（单条情报 → 生成 Prompt 供 CodeBuddy 执行） */
feed.post("/deep-dive", async (c) => {
  const { feedItemId } = await c.req.json();
  if (!feedItemId) {
    return c.json({ error: "feedItemId 是必填项" }, 400);
  }

  const items = await getFeedItemsByIds([feedItemId]);
  if (items.length === 0) {
    return c.json({ error: "未找到指定的情报条目" }, 404);
  }

  const feedItem = items[0];
  const { diveId, prompt } = generateDeepDivePrompt(feedItem, PROJECT_ROOT);

  // 创建 pending 记录
  await createPendingDeepDive(diveId, feedItem);

  return c.json({
    id: diveId,
    status: "pending",
    prompt,
    feedItem: {
      id: feedItem.id,
      title: feedItem.title,
    },
  });
});

/** 获取深入研究列表 */
feed.get("/deep-dives", async (c) => {
  const index = await getDeepDiveIndex();
  return c.json(index);
});

/** 获取深入研究详情 */
feed.get("/deep-dive/:diveId", async (c) => {
  const diveId = c.req.param("diveId");
  const detail = await getDeepDiveDetail(diveId);

  if (!detail.metadata && !detail.hasReport) {
    return c.json({ error: "深入研究不存在" }, 404);
  }

  return c.json(detail);
});

/** 获取深入研究 HTML 报告 */
feed.get("/deep-dive/:diveId/report", async (c) => {
  const diveId = c.req.param("diveId");
  const html = await getDeepDiveReport(diveId);

  if (!html) {
    return c.json({ error: "报告尚未生成" }, 404);
  }

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
});

export default feed;
