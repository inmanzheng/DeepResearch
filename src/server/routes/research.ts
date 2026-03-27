/**
 * Research API Routes
 *
 * GET    /api/researches              — 获取研究列表
 * GET    /api/researches/:id          — 获取研究详情
 * POST   /api/researches              — 新建研究任务（支持持续循环）
 * GET    /api/researches/:id/progress — SSE 进度流
 * POST   /api/researches/:id/pause    — 暂停研究
 * POST   /api/researches/:id/resume   — 恢复研究
 * POST   /api/researches/:id/stop     — 停止研究
 * PUT    /api/researches/:id/config   — 更新研究配置
 */

import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { ResearchSession } from "../../core/engine";
import type { ResearchRequest, ResearchConfig } from "../../core/types";
import {
  listResearches,
  getResearchDetail,
  registerTask,
  updateTaskStatus,
  createProgressCallback,
  addSubscriber,
  pauseResearch,
  resumeResearch,
  stopResearch,
  updateResearchConfig,
  getSession,
} from "../services/research-service";

const research = new Hono();

/**
 * 获取研究列表
 */
research.get("/", async (c) => {
  const tasks = await listResearches();
  return c.json({ data: tasks });
});

/**
 * 获取研究详情
 */
research.get("/:id", async (c) => {
  const id = c.req.param("id");
  const detail = await getResearchDetail(id);

  if (!detail) {
    return c.json({ error: "研究课题不存在" }, 404);
  }

  return c.json({ data: detail });
});

/**
 * 新建研究任务（支持持续循环模式）
 */
research.post("/", async (c) => {
  const body = await c.req.json<{
    topic: string;
    purpose?: string;
    role?: string;
    maxRounds?: number;
    maxQueriesPerRound?: number;
    cycleIntervalSeconds?: number;
  }>();

  if (!body.topic) {
    return c.json({ error: "请提供研究主题" }, 400);
  }

  // 生成任务 ID
  const date = new Date().toISOString().split("T")[0];
  const slug = body.topic
    .replace(/[^\w\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 40);
  const taskId = `${date}-${slug}`;
  const outputDir = `research/topics/${taskId}`;

  // 构建请求
  const request: ResearchRequest = {
    topic: body.topic,
    purpose: body.purpose,
    role: body.role,
    maxRounds: body.maxRounds || 2,
    maxQueriesPerRound: body.maxQueriesPerRound || 20,
    language: "zh",
  };

  // 构建配置
  const config: ResearchConfig = {
    maxRounds: body.maxRounds || 2,
    maxQueriesPerRound: body.maxQueriesPerRound || 20,
    concurrency: 5,
    cycleIntervalSeconds: body.cycleIntervalSeconds ?? 0,
    purpose: body.purpose,
    role: body.role,
  };

  // 创建研究会话
  const onProgress = createProgressCallback(taskId);
  const session = new ResearchSession(request, config, outputDir, {
    verbose: true,
    onProgress,
  });

  // 注册任务（带会话引用）
  registerTask(taskId, session);

  // 异步执行研究（不阻塞响应）
  session
    .run()
    .then(() => {
      if (session.isStopped) {
        updateTaskStatus(taskId, "stopped");
      } else {
        updateTaskStatus(taskId, "completed");
      }
    })
    .catch((err) => {
      console.error(`研究任务失败 [${taskId}]:`, err);
      updateTaskStatus(taskId, "failed");
      onProgress({ type: "error", message: err.message });
    });

  return c.json(
    {
      data: {
        taskId,
        status: "running",
        config,
      },
    },
    201
  );
});

/**
 * 暂停研究
 */
research.post("/:id/pause", async (c) => {
  const id = c.req.param("id");
  const success = pauseResearch(id);
  if (!success) {
    return c.json({ error: "无法暂停，研究不在运行状态" }, 400);
  }
  return c.json({ data: { status: "paused" } });
});

/**
 * 恢复研究
 */
research.post("/:id/resume", async (c) => {
  const id = c.req.param("id");
  const success = resumeResearch(id);
  if (!success) {
    return c.json({ error: "无法恢复，研究不在暂停状态" }, 400);
  }
  return c.json({ data: { status: "running" } });
});

/**
 * 停止研究
 */
research.post("/:id/stop", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ reason?: string }>().catch(() => ({}));
  const success = stopResearch(id, body.reason);
  if (!success) {
    return c.json({ error: "无法停止，研究已结束或不存在" }, 400);
  }
  return c.json({ data: { status: "stopped" } });
});

/**
 * 更新研究配置
 */
research.put("/:id/config", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<Partial<ResearchConfig>>();

  const success = updateResearchConfig(id, body);
  if (!success) {
    return c.json({ error: "无法更新配置，研究不存在或已结束" }, 400);
  }

  const session = getSession(id);
  return c.json({ data: { config: session?.currentConfig } });
});

/**
 * SSE 进度流
 */
research.get("/:id/progress", async (c) => {
  const id = c.req.param("id");

  return streamSSE(c, async (stream) => {
    // 发送初始连接确认
    await stream.writeSSE({
      data: JSON.stringify({ type: "connected", taskId: id }),
    });

    // 订阅进度事件
    let closed = false;
    const unsubscribe = addSubscriber(id, (eventData) => {
      if (!closed) {
        stream.writeSSE({ data: eventData }).catch(() => {
          closed = true;
        });
      }
    });

    // 保持连接直到关闭
    await new Promise<void>((resolve) => {
      stream.onAbort(() => {
        closed = true;
        unsubscribe();
        resolve();
      });
    });
  });
});

export default research;
