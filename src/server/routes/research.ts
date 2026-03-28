/**
 * Research API Routes（五阶段流水线 + 定时循环 + Prompt 模式）
 *
 * ─── 传统自闭环模式 ───
 * GET    /api/researches                  — 获取研究列表
 * GET    /api/researches/:id              — 获取研究详情
 * POST   /api/researches                  — 新建研究任务（启动方向分解阶段）
 * GET    /api/researches/:id/progress     — SSE 进度流
 * GET    /api/researches/:id/directions   — 获取 AI 生成的搜索方向
 * POST   /api/researches/:id/directions/confirm — 确认/编辑搜索方向并启动搜索
 * GET    /api/researches/:id/search-results — 获取搜索结果列表
 * POST   /api/researches/:id/select       — 提交用户选择，触发深入研究
 * POST   /api/researches/:id/retry        — 重试失败的阶段
 * POST   /api/researches/:id/pause        — 暂停研究
 * POST   /api/researches/:id/resume       — 恢复研究
 * POST   /api/researches/:id/stop         — 停止研究
 * PUT    /api/researches/:id/config       — 更新研究配置
 * GET    /api/researches/sources          — 获取所有可用搜索平台列表
 * POST   /api/researches/:id/schedule     — 启用/更新定时循环
 * DELETE /api/researches/:id/schedule     — 停用定时循环
 * POST   /api/researches/:id/schedule/pause  — 暂停定时循环
 * POST   /api/researches/:id/schedule/resume — 恢复定时循环
 *
 * ─── Prompt 模式（Web APP ↔ CodeBuddy） ───
 * POST   /api/researches/prompt           — 新建 Prompt 模式任务（生成方向分解 Prompt）
 * POST   /api/researches/:id/generate-search-prompt      — 生成搜索执行 Prompt
 * POST   /api/researches/:id/generate-deepdive-prompt    — 生成深入研究 Prompt
 * POST   /api/researches/:id/generate-report-prompt      — 生成报告 Prompt
 * POST   /api/researches/:id/generate-feedback-prompt    — 生成反馈微调 Prompt
 * POST   /api/researches/:id/import-decompose            — 导入方向分解结果
 * POST   /api/researches/:id/import-search               — 导入搜索结果
 * POST   /api/researches/:id/import-deepdive             — 导入深入研究结果
 * POST   /api/researches/:id/import-report               — 导入报告结果
 */

import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { ResearchSession } from "../../core/engine";
import type { ResearchRequest, ResearchConfig, ScheduleInterval, SearchDimension, SearchSource } from "../../core/types";
import { SOURCE_REGISTRY } from "../../source-strategy/index";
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
  getSearchResults,
  saveSearchResults,
  submitSelection,
  retryFailedPhase,
  saveDirections,
  getDirections,
} from "../services/research-service";
import {
  initPromptTask,
  generateSearchPrompt,
  generateDeepDivePrompt,
  generateReportPrompt,
  generateFeedbackPrompt,
  importDecomposeResult,
  importSearchResult,
  importDeepDiveResult,
  importReportResult,
  getPromptContext,
  getCurrentPrompt,
  loadSearchRounds,
} from "../services/prompt-service";
import {
  enableSchedule,
  disableSchedule,
  pauseSchedule,
  resumeSchedule,
  updateScheduleInterval,
  getScheduleConfig,
} from "../services/schedule-service";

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
 * 获取所有可用搜索平台列表
 */
research.get("/sources", async (c) => {
  const sources = SOURCE_REGISTRY.map((s) => ({
    id: s.id,
    name: s.name,
    bestFor: s.bestFor,
    contentType: s.contentType,
    langBias: s.langBias,
  }));
  return c.json({ data: sources });
});

/**
 * 新建研究任务（启动方向分解阶段）
 */
research.post("/", async (c) => {
  const body = await c.req.json<{
    topic: string;
    purpose?: string;
    role?: string;
    customSources?: SearchSource[];
    schedule?: {
      enabled: boolean;
      interval: ScheduleInterval;
    };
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
    maxRounds: 2,
    maxQueriesPerRound: 20,
    language: "zh",
    schedule: body.schedule,
    customSources: body.customSources,
  };

  // 构建配置
  const config: ResearchConfig = {
    maxRounds: 2,
    maxQueriesPerRound: 20,
    concurrency: 5,
    cycleIntervalSeconds: 0,
    purpose: body.purpose,
    role: body.role,
  };

  // 创建研究会话
  const onProgress = createProgressCallback(taskId);
  const session = new ResearchSession(request, config, outputDir, {
    verbose: true,
    onProgress,
  });

  // 注册任务（初始状态为 decomposing）
  registerTask(taskId, session, "decomposing");

  // 如果启用了定时循环，注册调度
  let scheduleConfig;
  if (body.schedule?.enabled && body.schedule.interval) {
    scheduleConfig = enableSchedule(taskId, body.schedule.interval, request, config);
  }

  // 异步执行方向分解（不阻塞响应）
  (async () => {
    const dimensions = await session.runDecomposePhase();
    // 保存搜索方向
    saveDirections(taskId, dimensions);
    // 更新状态为等待用户确认方向
    updateTaskStatus(taskId, "awaiting_direction");
  })().catch((err) => {
    console.error(`方向分解失败 [${taskId}]:`, err);
    updateTaskStatus(taskId, "failed", {
      failedAt: "searching",
      failedReason: err.message,
    });
    onProgress({ type: "error", message: err.message });
  });

  return c.json(
    {
      data: {
        taskId,
        status: "decomposing",
        schedule: scheduleConfig,
      },
    },
    201
  );
});

/**
 * 获取 AI 生成的搜索方向
 */
research.get("/:id/directions", async (c) => {
  const id = c.req.param("id");
  const directions = await getDirections(id);

  if (!directions) {
    return c.json({ error: "搜索方向不存在或尚未生成" }, 404);
  }

  return c.json({ data: directions });
});

/**
 * 确认/编辑搜索方向并启动搜索
 */
research.post("/:id/directions/confirm", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{
    dimensions: SearchDimension[];
    userNotes?: string;
    customSources?: SearchSource[];
  }>();

  if (!body.dimensions || !Array.isArray(body.dimensions)) {
    return c.json({ error: "请提供确认后的搜索方向" }, 400);
  }

  const session = getSession(id);
  if (!session) {
    return c.json({ error: "研究任务不存在" }, 404);
  }

  // 更新状态为搜索中
  updateTaskStatus(id, "searching");

  const onProgress = createProgressCallback(id);

  // 异步执行搜索阶段（基于用户确认的方向）
  (async () => {
    const { items } = await session.runSearchPhaseWithDimensions(
      body.dimensions,
      body.userNotes,
      body.customSources,
    );
    // 保存搜索结果
    await saveSearchResults(id, items);
    // 更新状态为等待用户选择
    updateTaskStatus(id, "awaiting_selection");
    onProgress({
      type: "search_phase_done",
      totalResults: items.length,
      recommendedCount: items.filter((i) => i.recommended).length,
    });
  })().catch((err) => {
    console.error(`搜索阶段失败 [${id}]:`, err);
    updateTaskStatus(id, "failed", {
      failedAt: "searching",
      failedReason: err.message,
    });
    onProgress({ type: "error", message: err.message });
  });

  return c.json({ data: { status: "searching" } });
});

/**
 * 获取搜索结果列表
 */
research.get("/:id/search-results", async (c) => {
  const id = c.req.param("id");
  const results = await getSearchResults(id);

  if (!results) {
    return c.json({ error: "搜索结果不存在或搜索尚未完成" }, 404);
  }

  return c.json({ data: results });
});

/**
 * 提交用户选择，触发深入研究
 */
research.post("/:id/select", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ selectedIds: string[] }>();

  if (!body.selectedIds || !Array.isArray(body.selectedIds)) {
    return c.json({ error: "请提供选择的搜索结果 ID 列表" }, 400);
  }

  const result = await submitSelection(id, body.selectedIds);

  if (!result.success) {
    return c.json({ error: result.error }, 400);
  }

  return c.json({ data: { status: "deep_diving" } });
});

/**
 * 重试失败的阶段
 */
research.post("/:id/retry", async (c) => {
  const id = c.req.param("id");
  const result = await retryFailedPhase(id);

  if (!result.success) {
    return c.json({ error: result.error }, 400);
  }

  return c.json({ data: { status: "retrying" } });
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
 * 启用/更新定时循环
 */
research.post("/:id/schedule", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ interval: ScheduleInterval }>();

  if (!body.interval || !["30m", "1d", "3d", "7d"].includes(body.interval)) {
    return c.json({ error: "无效的循环间隔，支持: 30m, 1d, 3d, 7d" }, 400);
  }

  const session = getSession(id);

  // 如果已有调度配置，更新间隔
  const existing = getScheduleConfig(id);
  if (existing?.enabled) {
    const request: ResearchRequest = {
      topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
      purpose: session?.currentConfig.purpose,
      role: session?.currentConfig.role,
      language: "zh",
    };
    const config: ResearchConfig = session?.currentConfig || {
      maxRounds: 2,
      maxQueriesPerRound: 20,
      concurrency: 5,
      cycleIntervalSeconds: 0,
    };
    const updated = updateScheduleInterval(id, body.interval, request, config);
    return c.json({ data: { schedule: updated } });
  }

  // 新建调度
  const request: ResearchRequest = {
    topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    purpose: session?.currentConfig.purpose,
    role: session?.currentConfig.role,
    language: "zh",
  };
  const config: ResearchConfig = session?.currentConfig || {
    maxRounds: 2,
    maxQueriesPerRound: 20,
    concurrency: 5,
    cycleIntervalSeconds: 0,
  };

  const scheduleConfig = enableSchedule(id, body.interval, request, config);
  return c.json({ data: { schedule: scheduleConfig } });
});

/**
 * 停用定时循环
 */
research.delete("/:id/schedule", async (c) => {
  const id = c.req.param("id");
  const success = disableSchedule(id);
  if (!success) {
    return c.json({ error: "未找到定时循环配置" }, 404);
  }
  return c.json({ data: { disabled: true } });
});

/**
 * 暂停定时循环
 */
research.post("/:id/schedule/pause", async (c) => {
  const id = c.req.param("id");
  const success = pauseSchedule(id);
  if (!success) {
    return c.json({ error: "无法暂停，定时循环不在运行状态" }, 400);
  }
  return c.json({ data: { paused: true } });
});

/**
 * 恢复定时循环
 */
research.post("/:id/schedule/resume", async (c) => {
  const id = c.req.param("id");
  const session = getSession(id);

  const request: ResearchRequest = {
    topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    purpose: session?.currentConfig.purpose,
    role: session?.currentConfig.role,
    language: "zh",
  };
  const config: ResearchConfig = session?.currentConfig || {
    maxRounds: 2,
    maxQueriesPerRound: 20,
    concurrency: 5,
    cycleIntervalSeconds: 0,
  };

  const success = resumeSchedule(id, request, config);
  if (!success) {
    return c.json({ error: "无法恢复，定时循环不在暂停状态" }, 400);
  }
  return c.json({ data: { resumed: true } });
});

// ─── Prompt 模式路由（Web APP ↔ CodeBuddy） ───

/**
 * 新建 Prompt 模式任务 — 生成方向分解 Prompt
 */
research.post("/prompt", async (c) => {
  const body = await c.req.json<{
    topic: string;
    purpose?: string;
    role?: string;
    customSources?: SearchSource[];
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

  const request: ResearchRequest = {
    topic: body.topic,
    purpose: body.purpose,
    role: body.role,
    language: "zh",
    customSources: body.customSources,
  };

  // 注册任务（Prompt 模式，不需要 session）
  registerTask(taskId, undefined, "prompt_decompose_ready");

  // 生成方向分解 Prompt
  const promptPkg = initPromptTask(taskId, request);

  return c.json(
    {
      data: {
        taskId,
        status: "prompt_decompose_ready",
        prompt: promptPkg,
      },
    },
    201
  );
});

/**
 * 获取当前 Prompt（页面刷新后恢复用）
 */
research.get("/:id/current-prompt", async (c) => {
  const id = c.req.param("id");
  const prompt = getCurrentPrompt(id);

  if (!prompt) {
    return c.json({ error: "当前无可用的 Prompt" }, 404);
  }

  return c.json({ data: { prompt } });
});

/**
 * 导入方向分解结果
 */
research.post("/:id/import-decompose", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ result: string }>();

  if (!body.result) {
    return c.json({ error: "请提供 CodeBuddy 返回的 JSON 结果" }, 400);
  }

  const result = await importDecomposeResult(id, body.result);
  if (!result.success) {
    return c.json({ error: result.error, warnings: result.warnings }, 400);
  }

  return c.json({
    data: {
      status: "awaiting_direction",
      dimensions: result.dimensions,
      warnings: result.warnings,
    },
  });
});

/**
 * 生成搜索执行 Prompt
 */
research.post("/:id/generate-search-prompt", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{
    dimensions: SearchDimension[];
    customSources?: string[];
  }>();

  if (!body.dimensions || !Array.isArray(body.dimensions)) {
    return c.json({ error: "请提供确认后的搜索维度" }, 400);
  }

  // 读取任务上下文
  const ctx = getPromptContext(id);
  const request: ResearchRequest = ctx?.request || {
    topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    language: "zh",
  };

  const promptPkg = generateSearchPrompt(id, request, body.dimensions, body.customSources);
  updateTaskStatus(id, "prompt_search_ready");

  return c.json({ data: { status: "prompt_search_ready", prompt: promptPkg } });
});

/**
 * 导入搜索结果
 */
research.post("/:id/import-search", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ result: string }>();

  if (!body.result) {
    return c.json({ error: "请提供 CodeBuddy 返回的搜索结果 JSON" }, 400);
  }

  const result = await importSearchResult(id, body.result);
  if (!result.success) {
    return c.json({ error: result.error, warnings: result.warnings }, 400);
  }

  return c.json({
    data: {
      status: "awaiting_selection",
      itemCount: result.items?.length,
      warnings: result.warnings,
    },
  });
});

/**
 * 生成深入研究 Prompt
 */
research.post("/:id/generate-deepdive-prompt", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ selectedIds: string[] }>();

  if (!body.selectedIds || body.selectedIds.length === 0) {
    return c.json({ error: "请至少选择一条搜索结果" }, 400);
  }

  // 读取搜索结果
  const allItems = await getSearchResults(id);
  if (!allItems) {
    return c.json({ error: "搜索结果不存在" }, 404);
  }

  const selectedItems = allItems.filter((item) =>
    body.selectedIds.includes(item.id)
  );
  if (selectedItems.length === 0) {
    return c.json({ error: "未找到匹配的搜索结果" }, 400);
  }

  // 保存用户选择
  const dirPath = `research/topics/${id}`;
  const { mkdir: mkdirFs } = await import("fs/promises");
  await mkdirFs(dirPath, { recursive: true });
  await Bun.write(
    `${dirPath}/user-selection.json`,
    JSON.stringify({ selectedIds: body.selectedIds, submittedAt: new Date().toISOString() }, null, 2)
  );

  const ctx = getPromptContext(id);
  const request: ResearchRequest = ctx?.request || {
    topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    language: "zh",
  };

  const promptPkg = generateDeepDivePrompt(id, request, selectedItems);
  updateTaskStatus(id, "prompt_deepdive_ready");

  return c.json({ data: { status: "prompt_deepdive_ready", prompt: promptPkg } });
});

/**
 * 导入深入研究结果
 */
research.post("/:id/import-deepdive", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ result: string }>();

  if (!body.result) {
    return c.json({ error: "请提供 CodeBuddy 返回的深入研究结果 JSON" }, 400);
  }

  const result = await importDeepDiveResult(id, body.result);
  if (!result.success) {
    return c.json({ error: result.error, warnings: result.warnings }, 400);
  }

  return c.json({
    data: {
      status: "prompt_report_ready",
      warnings: result.warnings,
    },
  });
});

/**
 * 生成报告 Prompt
 */
research.post("/:id/generate-report-prompt", async (c) => {
  const id = c.req.param("id");

  // 加载搜索轮次数据
  const rounds = await loadSearchRounds(id);

  const ctx = getPromptContext(id);
  const request: ResearchRequest = ctx?.request || {
    topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    language: "zh",
  };

  const promptPkg = generateReportPrompt(id, request, rounds);
  updateTaskStatus(id, "prompt_report_ready");

  return c.json({ data: { status: "prompt_report_ready", prompt: promptPkg } });
});

/**
 * 导入报告结果
 */
research.post("/:id/import-report", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ result: string }>();

  if (!body.result) {
    return c.json({ error: "请提供 CodeBuddy 返回的报告 JSON" }, 400);
  }

  const result = await importReportResult(id, body.result);
  if (!result.success) {
    return c.json({ error: result.error, warnings: result.warnings }, 400);
  }

  return c.json({
    data: {
      status: "completed",
      warnings: result.warnings,
    },
  });
});

/**
 * 生成反馈微调 Prompt
 */
research.post("/:id/generate-feedback-prompt", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{
    dimensions: SearchDimension[];
    userNotes: string;
    customSources?: string[];
  }>();

  if (!body.userNotes) {
    return c.json({ error: "请提供反馈内容" }, 400);
  }

  const ctx = getPromptContext(id);
  const request: ResearchRequest = ctx?.request || {
    topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    language: "zh",
  };

  const dimensions = body.dimensions || (await getDirections(id)) || [];
  const promptPkg = generateFeedbackPrompt(
    id,
    request,
    dimensions,
    body.userNotes,
    body.customSources
  );

  return c.json({ data: { prompt: promptPkg } });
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
