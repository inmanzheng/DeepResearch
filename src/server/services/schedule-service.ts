/**
 * Schedule Service — 定时循环研究调度器
 *
 * 支持 30 分钟 / 1 天 / 3 天 / 7 天 的定时循环研究。
 * 每次循环获取最新信息，与历史数据对比查漏补缺。
 */

import { readFile } from "fs/promises";
import { join, resolve } from "path";
import type {
  ScheduleInterval,
  ScheduleConfig,
  SearchResultItem,
  OnProgressCallback,
  ResearchRequest,
  ResearchConfig,
} from "../../core/types";
import { ResearchSession } from "../../core/engine";
import {
  registerTask,
  updateTaskStatus,
  createProgressCallback,
  saveSearchResults,
  getSearchResults,
  getSession,
} from "./research-service";

const RESEARCH_DIR = resolve(import.meta.dir, "../../../research/topics");

/** 间隔对应的毫秒数 */
const INTERVAL_MS: Record<ScheduleInterval, number> = {
  "30m": 30 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "3d": 3 * 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

/** 间隔的中文标签 */
export const INTERVAL_LABELS: Record<ScheduleInterval, string> = {
  "30m": "每 30 分钟",
  "1d": "每天",
  "3d": "每 3 天",
  "7d": "每 7 天",
};

/** 活跃的定时器映射 */
const activeTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** 每个任务的调度配置缓存 */
const scheduleConfigs = new Map<string, ScheduleConfig>();

/**
 * 为任务启用定时循环
 */
export function enableSchedule(
  taskId: string,
  interval: ScheduleInterval,
  request: ResearchRequest,
  config: ResearchConfig
): ScheduleConfig {
  // 如果已有定时器，先清除
  disableSchedule(taskId);

  const nextRunAt = new Date(Date.now() + INTERVAL_MS[interval]).toISOString();

  const scheduleConfig: ScheduleConfig = {
    enabled: true,
    interval,
    nextRunAt,
    lastRunAt: undefined,
    completedCycles: 0,
    paused: false,
  };

  scheduleConfigs.set(taskId, scheduleConfig);

  // 保存调度配置到文件
  saveScheduleConfig(taskId, scheduleConfig);

  // 启动定时器
  scheduleNextRun(taskId, interval, request, config);

  return scheduleConfig;
}

/**
 * 停用任务的定时循环
 */
export function disableSchedule(taskId: string): boolean {
  const timer = activeTimers.get(taskId);
  if (timer) {
    clearTimeout(timer);
    activeTimers.delete(taskId);
  }

  const config = scheduleConfigs.get(taskId);
  if (config) {
    config.enabled = false;
    config.nextRunAt = undefined;
    scheduleConfigs.set(taskId, config);
    saveScheduleConfig(taskId, config);
    return true;
  }

  return false;
}

/**
 * 暂停定时循环
 */
export function pauseSchedule(taskId: string): boolean {
  const config = scheduleConfigs.get(taskId);
  if (!config || !config.enabled) return false;

  const timer = activeTimers.get(taskId);
  if (timer) {
    clearTimeout(timer);
    activeTimers.delete(taskId);
  }

  config.paused = true;
  config.nextRunAt = undefined;
  scheduleConfigs.set(taskId, config);
  saveScheduleConfig(taskId, config);

  return true;
}

/**
 * 恢复定时循环
 */
export function resumeSchedule(
  taskId: string,
  request: ResearchRequest,
  config: ResearchConfig
): boolean {
  const scheduleConfig = scheduleConfigs.get(taskId);
  if (!scheduleConfig || !scheduleConfig.enabled || !scheduleConfig.paused) {
    return false;
  }

  scheduleConfig.paused = false;
  const nextRunAt = new Date(
    Date.now() + INTERVAL_MS[scheduleConfig.interval]
  ).toISOString();
  scheduleConfig.nextRunAt = nextRunAt;
  scheduleConfigs.set(taskId, scheduleConfig);
  saveScheduleConfig(taskId, scheduleConfig);

  // 重新启动定时器
  scheduleNextRun(taskId, scheduleConfig.interval, request, config);

  return true;
}

/**
 * 更新循环间隔
 */
export function updateScheduleInterval(
  taskId: string,
  interval: ScheduleInterval,
  request: ResearchRequest,
  config: ResearchConfig
): ScheduleConfig | null {
  const scheduleConfig = scheduleConfigs.get(taskId);
  if (!scheduleConfig) return null;

  // 清除旧定时器
  const timer = activeTimers.get(taskId);
  if (timer) {
    clearTimeout(timer);
    activeTimers.delete(taskId);
  }

  scheduleConfig.interval = interval;

  if (scheduleConfig.enabled && !scheduleConfig.paused) {
    const nextRunAt = new Date(
      Date.now() + INTERVAL_MS[interval]
    ).toISOString();
    scheduleConfig.nextRunAt = nextRunAt;
    scheduleNextRun(taskId, interval, request, config);
  }

  scheduleConfigs.set(taskId, scheduleConfig);
  saveScheduleConfig(taskId, scheduleConfig);

  return scheduleConfig;
}

/**
 * 获取任务的调度配置
 */
export function getScheduleConfig(taskId: string): ScheduleConfig | undefined {
  return scheduleConfigs.get(taskId);
}

/**
 * 加载并恢复持久化的调度配置
 */
export async function loadScheduleConfig(
  taskId: string
): Promise<ScheduleConfig | null> {
  const filePath = join(RESEARCH_DIR, taskId, "schedule-config.json");
  const raw = await readFile(filePath, "utf-8").catch(() => null);
  if (!raw) return null;

  const config = JSON.parse(raw) as ScheduleConfig;
  scheduleConfigs.set(taskId, config);
  return config;
}

// ─── 内部方法 ───

/**
 * 安排下一次执行
 */
function scheduleNextRun(
  taskId: string,
  interval: ScheduleInterval,
  request: ResearchRequest,
  researchConfig: ResearchConfig
): void {
  const ms = INTERVAL_MS[interval];

  const timer = setTimeout(async () => {
    activeTimers.delete(taskId);
    await executeCycle(taskId, interval, request, researchConfig);
  }, ms);

  activeTimers.set(taskId, timer);
}

/**
 * 执行一次循环：搜索最新信息 → 与历史对比 → 更新报告
 */
async function executeCycle(
  taskId: string,
  interval: ScheduleInterval,
  request: ResearchRequest,
  researchConfig: ResearchConfig
): Promise<void> {
  const scheduleConfig = scheduleConfigs.get(taskId);
  if (!scheduleConfig || !scheduleConfig.enabled || scheduleConfig.paused) {
    return;
  }

  const cycleNumber = scheduleConfig.completedCycles + 1;
  const onProgress = createProgressCallback(taskId);

  // 通知前端循环开始
  onProgress({
    type: "schedule_cycle_start",
    cycle: cycleNumber,
    interval,
  });

  try {
    // 读取历史搜索结果用于对比
    const previousResults = await getSearchResults(taskId);

    // 更新任务状态为搜索中
    updateTaskStatus(taskId, "searching");

    // 创建新的研究会话执行搜索
    const session = new ResearchSession(request, researchConfig, `research/topics/${taskId}`, {
      verbose: true,
      onProgress,
    });

    // 注册到 running tasks（覆盖旧 session）
    registerTask(taskId, session, "searching");

    // 执行搜索阶段
    const { items: newItems } = await session.runSearchPhase();

    // 增量对比：查漏补缺
    const { merged, newCount, updatedCount } = mergeResults(
      previousResults || [],
      newItems
    );

    // 保存合并后的结果
    await saveSearchResults(taskId, merged);

    // 更新状态为等待选择
    updateTaskStatus(taskId, "awaiting_selection");

    // 通知搜索完成
    onProgress({
      type: "search_phase_done",
      totalResults: merged.length,
      recommendedCount: merged.filter((i) => i.recommended).length,
    });

    // 通知循环完成
    onProgress({
      type: "schedule_cycle_done",
      cycle: cycleNumber,
      newInsights: newCount,
      updatedInsights: updatedCount,
    });

    // 更新调度配置
    scheduleConfig.completedCycles = cycleNumber;
    scheduleConfig.lastRunAt = new Date().toISOString();
    const nextRunAt = new Date(
      Date.now() + INTERVAL_MS[interval]
    ).toISOString();
    scheduleConfig.nextRunAt = nextRunAt;
    scheduleConfigs.set(taskId, scheduleConfig);
    saveScheduleConfig(taskId, scheduleConfig);

    // 通知下次执行时间
    onProgress({
      type: "schedule_next_run",
      nextRunAt,
    });

    // 安排下一次
    scheduleNextRun(taskId, interval, request, researchConfig);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`定时循环 [${taskId}] 第 ${cycleNumber} 次执行失败:`, message);
    updateTaskStatus(taskId, "failed", {
      failedAt: "searching",
      failedReason: `定时循环第 ${cycleNumber} 次执行失败: ${message}`,
    });
    onProgress({ type: "error", message });

    // 即使失败也安排下一次
    if (scheduleConfig.enabled && !scheduleConfig.paused) {
      const nextRunAt = new Date(
        Date.now() + INTERVAL_MS[interval]
      ).toISOString();
      scheduleConfig.nextRunAt = nextRunAt;
      scheduleConfigs.set(taskId, scheduleConfig);
      saveScheduleConfig(taskId, scheduleConfig);
      scheduleNextRun(taskId, interval, request, researchConfig);
    }
  }
}

/**
 * 增量合并搜索结果：新结果与历史对比，查漏补缺
 *
 * - URL 相同的条目：更新内容（取最新的分析）
 * - 新的 URL：添加到列表
 * - 旧的 URL 在新结果中没出现：保留但标记为历史
 */
function mergeResults(
  previous: SearchResultItem[],
  current: SearchResultItem[]
): {
  merged: SearchResultItem[];
  newCount: number;
  updatedCount: number;
} {
  const urlMap = new Map<string, SearchResultItem>();
  let newCount = 0;
  let updatedCount = 0;

  // 先加入历史结果
  for (const item of previous) {
    urlMap.set(item.url, item);
  }

  // 用新结果覆盖或添加
  for (const item of current) {
    const existing = urlMap.get(item.url);
    if (existing) {
      // 如果评分或分析有更新，覆盖
      if (
        item.relevanceScore !== existing.relevanceScore ||
        item.soWhat !== existing.soWhat
      ) {
        urlMap.set(item.url, {
          ...item,
          // 保留旧的 id 以维护用户之前的选择
          id: existing.id,
        });
        updatedCount++;
      }
    } else {
      // 新条目
      urlMap.set(item.url, item);
      newCount++;
    }
  }

  const merged = Array.from(urlMap.values());
  // 按相关性评分降序排列
  merged.sort((a, b) => b.relevanceScore - a.relevanceScore);

  return { merged, newCount, updatedCount };
}

/**
 * 持久化调度配置到文件
 */
async function saveScheduleConfig(
  taskId: string,
  config: ScheduleConfig
): Promise<void> {
  try {
    const { mkdir: mkdirFs } = await import("fs/promises");
    const dirPath = join(RESEARCH_DIR, taskId);
    await mkdirFs(dirPath, { recursive: true });
    await Bun.write(
      join(dirPath, "schedule-config.json"),
      JSON.stringify(config, null, 2)
    );
  } catch (err) {
    console.error(`保存调度配置失败 [${taskId}]:`, err);
  }
}
