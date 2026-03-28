/**
 * DeepResearch API Server
 *
 * Bun + Hono HTTP 服务器入口
 * 端口: 3001（可通过 PORT 环境变量覆盖）
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import researchRoutes from "./routes/research";
import deepDiveRoutes from "./routes/deep-dive";
import productDesignRoutes from "./routes/product-design";
import prototypeRoutes from "./routes/prototype";
import feedRoutes from "./routes/feed";

const app = new Hono();

// 中间件
app.use("*", logger());
app.use("*", cors({
  origin: ["http://localhost:5173", "http://localhost:3000"],
  allowMethods: ["GET", "POST", "PUT", "DELETE"],
  allowHeaders: ["Content-Type"],
}));

// API 路由
app.route("/api/researches", researchRoutes);
app.route("/api/researches", deepDiveRoutes);
app.route("/api/researches", productDesignRoutes);
app.route("/api/researches", prototypeRoutes);
app.route("/api/feed", feedRoutes);

// 健康检查
app.get("/api/health", (c) => {
  return c.json({ status: "ok", service: "deep-research-api", version: "0.1.0" });
});

// 启动服务器
const port = parseInt(process.env.PORT || "3001", 10);
console.log(`\n🚀 DeepResearch API Server`);
console.log(`   http://localhost:${port}`);
console.log(`   API: http://localhost:${port}/api/researches`);
console.log(`   Feed: http://localhost:${port}/api/feed`);
console.log(`   Deep Dives: /api/researches/:id/deep-dives`);
console.log(`   Product Designs: /api/researches/:id/product-designs`);
console.log(`   Prototypes: /api/researches/:id/prototypes\n`);

export default {
  port,
  fetch: app.fetch,
};
