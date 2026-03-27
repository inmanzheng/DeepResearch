/**
 * Product Design API Routes
 *
 * GET    /api/researches/:researchId/product-designs              — 获取产品设计列表
 * GET    /api/researches/:researchId/product-designs/:designId    — 获取产品设计详情
 * POST   /api/researches/:researchId/product-designs              — 创建产品设计方案
 * GET    /api/researches/:researchId/product-designs/:designId/progress — SSE 进度流
 */

import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import {
  listProductDesigns,
  getProductDesignDetail,
  createProductDesign,
  addDesignSubscriber,
} from "../services/product-design-service";

const productDesign = new Hono();

/**
 * 获取产品设计方案列表
 */
productDesign.get("/:researchId/product-designs", async (c) => {
  const researchId = c.req.param("researchId");
  const designs = await listProductDesigns(researchId);
  return c.json({ data: designs });
});

/**
 * 获取产品设计方案详情
 */
productDesign.get("/:researchId/product-designs/:designId", async (c) => {
  const researchId = c.req.param("researchId");
  const designId = c.req.param("designId");
  const design = await getProductDesignDetail(researchId, designId);

  if (!design) {
    return c.json({ error: "产品设计方案不存在" }, 404);
  }

  return c.json({ data: design });
});

/**
 * 创建产品设计方案
 */
productDesign.post("/:researchId/product-designs", async (c) => {
  const researchId = c.req.param("researchId");
  const body = await c.req.json<{
    sourceType: "research" | "deep-dive";
    sourceId: string;
    name?: string;
  }>();

  if (!body.sourceId) {
    return c.json({ error: "请提供来源 ID" }, 400);
  }

  const design = await createProductDesign(researchId, body);
  return c.json({ data: design }, 201);
});

/**
 * SSE 进度流
 */
productDesign.get(
  "/:researchId/product-designs/:designId/progress",
  async (c) => {
    const researchId = c.req.param("researchId");
    const designId = c.req.param("designId");
    const runKey = `${researchId}/${designId}`;

    return streamSSE(c, async (stream) => {
      await stream.writeSSE({
        data: JSON.stringify({
          type: "connected",
          researchId,
          designId,
        }),
      });

      let closed = false;
      const unsubscribe = addDesignSubscriber(runKey, (eventData) => {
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

export default productDesign;
