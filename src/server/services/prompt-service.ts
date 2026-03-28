/**
 * Prompt Service — Prompt 模式服务层
 *
 * 封装 Web APP ↔ CodeBuddy 的 Prompt 模式逻辑：
 * 1. 各阶段 Prompt 生成（调用 prompt-builder 纯函数 + 读取任务上下文）
 * 2. 各阶段结果导入（调用 result-validator 校验 + 持久化）
 *
 * 与 research-service.ts 的关系：
 * - research-service 管理任务生命周期和传统自闭环模式
 * - prompt-service 专注 Prompt 模式的 Prompt 生成和结果导入
 * - 两者共享状态管理（updateTaskStatus / saveDirections 等）
 */

import { join, resolve } from "path";
import { readFile, mkdir } from "fs/promises";
import type {
  ResearchRequest,
  PromptStage,
  PromptPackage,
  ResultPackage,
  SearchDimension,
  SearchResultItem,
  SearchRound,
  Insight,
  ResearchReport,
  DecomposeResultData,
  SearchResultData,
  DeepDiveResultData,
  ReportResultData,
} from "../../core/types";
import {
  buildDecomposePrompt,
  buildFeedbackPrompt,
  buildSearchExecutionPrompt,
  buildDeepDivePrompt,
  buildReportPrompt,
  wrapPromptPackage,
} from "../../core/prompt-builder";
import {
  validateDecomposeResult,
  validateSearchResult,
  validateDeepDiveResult,
  validateReportResult,
  type ValidationResult,
} from "../../core/result-validator";
import {
  updateTaskStatus,
  saveDirections,
  getDirections,
  saveSearchResults,
  getSearchResults,
  emitEvent,
} from "./research-service";

const RESEARCH_DIR = resolve(import.meta.dir, "../../../research/topics");

/** Prompt 模式的任务上下文缓存 */
const promptTaskContext = new Map<
  string,
  {
    request: ResearchRequest;
    /** 当前阶段 */
    currentStage: PromptStage;
    /** 各阶段的原始 Prompt（用于调试/历史查看） */
    prompts: Map<PromptStage, PromptPackage>;
    /** 搜索轮次数据（深入研究和报告用） */
    searchRounds?: SearchRound[];
    /** 用户选中的条目 */
    selectedItems?: SearchResultItem[];
  }
>();

// ────────────────────────────────────────────
// 创建 Prompt 模式任务
// ────────────────────────────────────────────

/**
 * 为 Prompt 模式创建任务并生成初始 Prompt
 */
export function initPromptTask(
  taskId: string,
  request: ResearchRequest
): PromptPackage {
  const promptText = buildDecomposePrompt(request);
  const pkg = wrapPromptPackage("decompose", taskId, request, promptText);

  // 初始化上下文
  promptTaskContext.set(taskId, {
    request,
    currentStage: "decompose",
    prompts: new Map([["decompose", pkg]]),
  });

  return pkg;
}

// ────────────────────────────────────────────
// 各阶段 Prompt 生成
// ────────────────────────────────────────────

/**
 * 生成方向分解 Prompt
 */
export function generateDecomposePrompt(
  taskId: string,
  request: ResearchRequest
): PromptPackage {
  const promptText = buildDecomposePrompt(request);
  return wrapPromptPackage("decompose", taskId, request, promptText);
}

/**
 * 生成搜索执行 Prompt — 基于用户确认的方向
 */
export function generateSearchPrompt(
  taskId: string,
  request: ResearchRequest,
  dimensions: SearchDimension[],
  customSources?: string[]
): PromptPackage {
  const promptText = buildSearchExecutionPrompt(request, dimensions, customSources);
  const pkg = wrapPromptPackage("search", taskId, request, promptText, {
    dimensions,
    customSources,
  });

  // 更新上下文
  const ctx = promptTaskContext.get(taskId);
  if (ctx) {
    ctx.currentStage = "search";
    ctx.prompts.set("search", pkg);
  }

  return pkg;
}

/**
 * 生成反馈微调 Prompt
 */
export function generateFeedbackPrompt(
  taskId: string,
  request: ResearchRequest,
  currentDimensions: SearchDimension[],
  userNotes: string,
  customSources?: string[]
): PromptPackage {
  const promptText = buildFeedbackPrompt(request, currentDimensions, userNotes, customSources);
  return wrapPromptPackage("feedback", taskId, request, promptText, {
    currentDimensions,
    userNotes,
    customSources,
  });
}

/**
 * 生成深入研究 Prompt
 */
export function generateDeepDivePrompt(
  taskId: string,
  request: ResearchRequest,
  selectedItems: SearchResultItem[]
): PromptPackage {
  const promptText = buildDeepDivePrompt(request, selectedItems);
  const pkg = wrapPromptPackage("deep_dive", taskId, request, promptText, {
    selectedItems,
  });

  // 更新上下文
  const ctx = promptTaskContext.get(taskId);
  if (ctx) {
    ctx.currentStage = "deep_dive";
    ctx.selectedItems = selectedItems;
    ctx.prompts.set("deep_dive", pkg);
  }

  return pkg;
}

/**
 * 生成报告 Prompt
 */
export function generateReportPrompt(
  taskId: string,
  request: ResearchRequest,
  rounds: SearchRound[]
): PromptPackage {
  const promptText = buildReportPrompt(request, rounds);
  const pkg = wrapPromptPackage("report", taskId, request, promptText, {
    roundCount: rounds.length,
    insightCount: rounds.flatMap((r) => r.insights).length,
  });

  // 更新上下文
  const ctx = promptTaskContext.get(taskId);
  if (ctx) {
    ctx.currentStage = "report";
    ctx.searchRounds = rounds;
    ctx.prompts.set("report", pkg);
  }

  return pkg;
}

// ────────────────────────────────────────────
// 各阶段结果导入
// ────────────────────────────────────────────

/**
 * 导入方向分解结果
 */
export async function importDecomposeResult(
  taskId: string,
  jsonText: string
): Promise<{ success: boolean; error?: string; warnings?: string[]; dimensions?: SearchDimension[] }> {
  const validation = validateDecomposeResult(jsonText);
  if (!validation.valid) {
    return { success: false, error: validation.errors.join("; "), warnings: validation.warnings };
  }

  const data = validation.data!.data as DecomposeResultData;
  const dimensions = data.dimensions;

  // 保存方向
  await saveDirections(taskId, dimensions);
  updateTaskStatus(taskId, "awaiting_direction");

  // 发射 SSE 事件
  emitEvent(
    taskId,
    JSON.stringify({
      type: "direction_ready",
      dimensions,
    })
  );

  return { success: true, warnings: validation.warnings, dimensions };
}

/**
 * 导入搜索结果
 */
export async function importSearchResult(
  taskId: string,
  jsonText: string
): Promise<{ success: boolean; error?: string; warnings?: string[]; items?: SearchResultItem[] }> {
  const validation = validateSearchResult(jsonText);
  if (!validation.valid) {
    return { success: false, error: validation.errors.join("; "), warnings: validation.warnings };
  }

  const data = validation.data!.data as SearchResultData;
  const items = data.items;

  // 补全缺失字段
  items.forEach((item, i) => {
    if (!item.id) item.id = `sr-${i + 1}`;
    if (typeof item.recommended !== "boolean") {
      item.recommended = (item.relevanceScore || 0) >= 8;
    }
  });

  // 保存搜索结果
  await saveSearchResults(taskId, items);
  updateTaskStatus(taskId, "awaiting_selection");

  // 保存 rounds 数据（如果有）
  if (data.rounds && data.rounds.length > 0) {
    const dirPath = join(RESEARCH_DIR, taskId);
    await mkdir(dirPath, { recursive: true });
    await Bun.write(
      join(dirPath, "search-rounds.json"),
      JSON.stringify(data.rounds, null, 2)
    );
    // 更新上下文
    const ctx = promptTaskContext.get(taskId);
    if (ctx) ctx.searchRounds = data.rounds;
  }

  // 发射 SSE 事件
  emitEvent(
    taskId,
    JSON.stringify({
      type: "search_phase_done",
      totalResults: items.length,
      recommendedCount: items.filter((i) => i.recommended).length,
    })
  );

  return { success: true, warnings: validation.warnings, items };
}

/**
 * 导入深入研究结果
 */
export async function importDeepDiveResult(
  taskId: string,
  jsonText: string
): Promise<{ success: boolean; error?: string; warnings?: string[] }> {
  const validation = validateDeepDiveResult(jsonText);
  if (!validation.valid) {
    return { success: false, error: validation.errors.join("; "), warnings: validation.warnings };
  }

  const data = validation.data!.data as DeepDiveResultData;

  // 保存深入研究结果
  const dirPath = join(RESEARCH_DIR, taskId);
  await mkdir(dirPath, { recursive: true });
  await Bun.write(
    join(dirPath, "deep-dive-results.json"),
    JSON.stringify(data, null, 2)
  );

  // 合并到搜索轮次（用于报告生成）
  const ctx = promptTaskContext.get(taskId);
  if (ctx && data.rounds) {
    ctx.searchRounds = [...(ctx.searchRounds || []), ...data.rounds];
  }

  updateTaskStatus(taskId, "prompt_report_ready");

  // 发射 SSE 事件
  emitEvent(
    taskId,
    JSON.stringify({
      type: "deep_dive_phase_done",
      totalItems: data.insights?.length || data.rounds?.length || 0,
    })
  );

  return { success: true, warnings: validation.warnings };
}

/**
 * 导入报告结果
 */
export async function importReportResult(
  taskId: string,
  jsonText: string
): Promise<{ success: boolean; error?: string; warnings?: string[]; report?: any }> {
  const validation = validateReportResult(jsonText);
  if (!validation.valid) {
    return { success: false, error: validation.errors.join("; "), warnings: validation.warnings };
  }

  const data = validation.data!.data as ReportResultData;
  const reportContent = data.report;

  // 读取请求信息
  const ctx = promptTaskContext.get(taskId);
  const request = ctx?.request || {
    topic: taskId.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
  };

  // 构建完整 ResearchReport
  const rounds = ctx?.searchRounds || [];
  const allResults = rounds.flatMap((r) => r.results || []);

  const report: ResearchReport = {
    request: request as ResearchRequest,
    rounds,
    executiveSummary: reportContent.executiveSummary || "",
    keyFindings: reportContent.keyFindings || [],
    competitorMatrix: reportContent.competitorMatrix || [],
    trends: reportContent.trends || [],
    risksAndOpportunities: reportContent.risksAndOpportunities || {
      risks: [],
      opportunities: [],
    },
    actionItems: reportContent.actionItems || [],
    totalSearches: allResults.length,
    totalSources: new Set(allResults.map((r) => r.url).filter(Boolean)).size,
    generatedAt: new Date().toISOString(),
  };

  // 保存报告
  const dirPath = join(RESEARCH_DIR, taskId);
  await mkdir(dirPath, { recursive: true });
  await Bun.write(
    join(dirPath, "raw-data.json"),
    JSON.stringify(report, null, 2)
  );

  // 生成 Markdown 报告
  const { renderMarkdown } = await import("../../reporter/index");
  const markdown = renderMarkdown(report);
  await Bun.write(join(dirPath, "report.md"), markdown);

  updateTaskStatus(taskId, "completed");

  // 发射 SSE 事件
  emitEvent(
    taskId,
    JSON.stringify({
      type: "report_ready",
      taskId,
    })
  );

  return { success: true, warnings: validation.warnings, report };
}

// ────────────────────────────────────────────
// 辅助方法
// ────────────────────────────────────────────

/**
 * 获取任务的 Prompt 上下文
 */
export function getPromptContext(taskId: string) {
  return promptTaskContext.get(taskId);
}

/**
 * 获取当前阶段的 Prompt（用于页面刷新后恢复）
 */
export function getCurrentPrompt(taskId: string): PromptPackage | null {
  const ctx = promptTaskContext.get(taskId);
  if (!ctx) return null;
  return ctx.prompts.get(ctx.currentStage) || null;
}

/**
 * 读取任务的搜索轮次数据（从文件系统）
 */
export async function loadSearchRounds(taskId: string): Promise<SearchRound[]> {
  const ctx = promptTaskContext.get(taskId);
  if (ctx?.searchRounds) return ctx.searchRounds;

  const filePath = join(RESEARCH_DIR, taskId, "search-rounds.json");
  const raw = await readFile(filePath, "utf-8").catch(() => null);
  if (raw) return JSON.parse(raw);

  return [];
}
