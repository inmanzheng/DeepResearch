/**
 * Deep Dive API Routes
 *
 * GET    /api/researches/:researchId/deep-dives              — 获取深入研究列表
 * GET    /api/researches/:researchId/deep-dives/:diveId      — 获取深入研究详情
 * POST   /api/researches/:researchId/deep-dives              — 创建深入研究
 * GET    /api/researches/:researchId/deep-dives/:diveId/progress — SSE 进度流
 */

import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import {
  listDeepDives,
  getDeepDiveDetail,
  createDeepDive,
  addDiveSubscriber,
} from "../services/deep-dive-service";

const deepDive = new Hono();

/**
 * 获取深入研究列表
 */
deepDive.get("/:researchId/deep-dives", async (c) => {
  const researchId = c.req.param("researchId");
  const dives = await listDeepDives(researchId);
  return c.json({ data: dives });
});

/**
 * 获取深入研究详情
 */
deepDive.get("/:researchId/deep-dives/:diveId", async (c) => {
  const researchId = c.req.param("researchId");
  const diveId = c.req.param("diveId");
  const detail = await getDeepDiveDetail(researchId, diveId);

  if (!detail) {
    return c.json({ error: "深入研究不存在" }, 404);
  }

  return c.json({ data: detail });
});

/**
 * 创建深入研究任务
 */
deepDive.post("/:researchId/deep-dives", async (c) => {
  const researchId = c.req.param("researchId");
  const body = await c.req.json<{
    sourceType: "key-finding" | "insight";
    title: string;
    content: string;
    sources: string[];
    relevanceScore?: number;
  }>();

  if (!body.title || !body.content) {
    return c.json({ error: "请提供标题和内容" }, 400);
  }

  const task = await createDeepDive(researchId, body);
  return c.json({ data: task }, 201);
});

/**
 * SSE 进度流
 */
deepDive.get("/:researchId/deep-dives/:diveId/progress", async (c) => {
  const researchId = c.req.param("researchId");
  const diveId = c.req.param("diveId");
  const runKey = `${researchId}/${diveId}`;

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      data: JSON.stringify({ type: "connected", researchId, diveId }),
    });

    let closed = false;
    const unsubscribe = addDiveSubscriber(runKey, (eventData) => {
      if (!closed) {
        stream.writeSSE({ data: eventData }).catch(() => {
          closed = true;
        });
      }
    });

    await new Promise<void>((resolve) => {
      stream.onAbort(() => {
        closed = true;
        unsubscribe();
        resolve();
      });
    });
  });
});

export default deepDive;
