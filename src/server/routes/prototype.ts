/**
 * Prototype API Routes
 *
 * GET    /api/researches/:researchId/prototypes                    — 获取原型列表
 * GET    /api/researches/:researchId/prototypes/:prototypeId       — 获取原型详情
 * POST   /api/researches/:researchId/prototypes                    — 创建原型
 * GET    /api/researches/:researchId/prototypes/:prototypeId/html  — 获取原型 HTML（iframe 渲染用）
 * GET    /api/researches/:researchId/prototypes/:prototypeId/progress — SSE 进度流
 */

import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import {
  listPrototypes,
  getPrototypeDetail,
  createPrototype,
  getPrototypeHTML,
  addPrototypeSubscriber,
} from "../services/prototype-service";

const prototype = new Hono();

/**
 * 获取原型列表
 */
prototype.get("/:researchId/prototypes", async (c) => {
  const researchId = c.req.param("researchId");
  const prototypes = await listPrototypes(researchId);
  return c.json({ data: prototypes });
});

/**
 * 获取原型详情
 */
prototype.get("/:researchId/prototypes/:prototypeId", async (c) => {
  const researchId = c.req.param("researchId");
  const prototypeId = c.req.param("prototypeId");
  const detail = await getPrototypeDetail(researchId, prototypeId);

  if (!detail) {
    return c.json({ error: "原型不存在" }, 404);
  }

  return c.json({ data: detail });
});

/**
 * 创建可交互原型
 */
prototype.post("/:researchId/prototypes", async (c) => {
  const researchId = c.req.param("researchId");
  const body = await c.req.json<{
    productDesignId: string;
  }>();

  if (!body.productDesignId) {
    return c.json({ error: "请提供产品设计方案 ID" }, 400);
  }

  const proto = await createPrototype(researchId, body);
  return c.json({ data: proto }, 201);
});

/**
 * 获取原型 HTML 内容（用于 iframe 渲染）
 */
prototype.get("/:researchId/prototypes/:prototypeId/html", async (c) => {
  const researchId = c.req.param("researchId");
  const prototypeId = c.req.param("prototypeId");
  const html = await getPrototypeHTML(researchId, prototypeId);

  if (!html) {
    return c.json({ error: "原型 HTML 不存在" }, 404);
  }

  // 直接返回 HTML 内容，Content-Type 为 text/html
  return c.html(html);
});

/**
 * SSE 进度流
 */
prototype.get(
  "/:researchId/prototypes/:prototypeId/progress",
  async (c) => {
    const researchId = c.req.param("researchId");
    const prototypeId = c.req.param("prototypeId");
    const runKey = `${researchId}/${prototypeId}`;

    return streamSSE(c, async (stream) => {
      await stream.writeSSE({
        data: JSON.stringify({
          type: "connected",
          researchId,
          prototypeId,
        }),
      });

      let closed = false;
      const unsubscribe = addPrototypeSubscriber(runKey, (eventData) => {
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
  }
);

export default prototype;
