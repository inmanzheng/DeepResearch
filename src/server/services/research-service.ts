/**
 * Research Service — 研究任务管理
 *
 * 扫描 research/topics/ 目录，构建研究列表，
 * 解析报告文件，管理进行中的研究任务。
 * 支持持续循环研究：暂停/恢复/更新配置/停止。
 */

import { readdir, readFile, stat } from "fs/promises";
import { join, resolve } from "path";
import type {
  ResearchTask,
  ResearchReport,
  ResearchConfig,
  OnProgressCallback,
} from "../../core/types";
import { ResearchSession } from "../../core/engine";

const RESEARCH_DIR = resolve(import.meta.dir, "../../../research/topics");

/** 正在进行的研究任务 */
const runningTasks = new Map<
  string,
  {
    status: "running" | "completed" | "failed" | "paused" | "stopped";
    session?: ResearchSession;
    config?: ResearchConfig;
  }
>();

/** SSE 订阅者 */
const subscribers = new Map<string, Set<(event: string) => void>>();

/**
 * 获取所有研究课题列表
 */
export async function listResearches(): Promise<ResearchTask[]> {
  const tasks: ResearchTask[] = [];

  // 扫描已完成的研究目录
  const dirs = await readdir(RESEARCH_DIR).catch(() => [] as string[]);

  for (const dirName of dirs) {
    const dirPath = join(RESEARCH_DIR, dirName);
    const dirStat = await stat(dirPath).catch(() => null);
    if (!dirStat?.isDirectory()) continue;

    const task = await parseResearchDir(dirName, dirPath);
    if (task) tasks.push(task);
  }

  // 加入正在运行的任务
  for (const [id, info] of runningTasks) {
    const existing = tasks.find((t) => t.id === id);
    if (existing) {
      // 更新状态
      existing.status = info.status;
      if (info.session) {
        existing.cycleCount = info.session.cycleCount;
        existing.config = info.session.currentConfig;
      }
    } else {
      tasks.push({
        id,
        topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
        status: info.status,
        createdAt: new Date().toISOString(),
        cycleCount: info.session?.cycleCount,
        config: info.session?.currentConfig,
      });
    }
  }

  // 按时间倒序
  return tasks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * 获取单个研究详情（包含完整报告数据）
 */
export async function getResearchDetail(id: string): Promise<{
  task: ResearchTask;
  report?: ResearchReport;
  reportMd?: string;
  insightsMd?: string;
  searchLogMd?: string;
} | null> {
  const dirPath = join(RESEARCH_DIR, id);
  const dirStat = await stat(dirPath).catch(() => null);
  if (!dirStat?.isDirectory()) {
    // 可能是正在运行的任务
    const running = runningTasks.get(id);
    if (running) {
      return {
        task: {
          id,
          topic: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
          status: running.status,
          createdAt: new Date().toISOString(),
          cycleCount: running.session?.cycleCount,
          config: running.session?.currentConfig,
        },
      };
    }
    return null;
  }

  const task = await parseResearchDir(id, dirPath);
  if (!task) return null;

  // 合并运行时状态
  const running = runningTasks.get(id);
  if (running) {
    task.status = running.status;
    if (running.session) {
      task.cycleCount = running.session.cycleCount;
      task.config = running.session.currentConfig;
    }
  }

  // 读取报告内容
  const reportMd = await readFile(join(dirPath, "report.md"), "utf-8").catch(
    () => undefined
  );
  const insightsMd = await readFile(
    join(dirPath, "insights.md"),
    "utf-8"
  ).catch(() => undefined);
  const searchLogMd = await readFile(
    join(dirPath, "search-log.md"),
    "utf-8"
  ).catch(() => undefined);

  // 尝试读取 raw-data.json 获取结构化数据
  let report: ResearchReport | undefined;
  const rawData = await readFile(
    join(dirPath, "raw-data.json"),
    "utf-8"
  ).catch(() => null);
  if (rawData) {
    report = JSON.parse(rawData);
  }

  return { task, report, reportMd, insightsMd, searchLogMd };
}

/**
 * 注册运行中的任务
 */
export function registerTask(
  id: string,
  session?: ResearchSession
): void {
  runningTasks.set(id, { status: "running", session });
}

/**
 * 更新任务状态
 */
export function updateTaskStatus(
  id: string,
  status: "running" | "completed" | "failed" | "paused" | "stopped"
): void {
  const task = runningTasks.get(id);
  if (task) {
    task.status = status;
  } else {
    runningTasks.set(id, { status });
  }
}

/**
 * 获取研究会话
 */
export function getSession(id: string): ResearchSession | undefined {
  return runningTasks.get(id)?.session;
}

/**
 * 暂停研究
 */
export function pauseResearch(id: string): boolean {
  const task = runningTasks.get(id);
  if (!task?.session || task.status !== "running") return false;
  task.session.pause();
  task.status = "paused";
  return true;
}

/**
 * 恢复研究
 */
export function resumeResearch(id: string): boolean {
  const task = runningTasks.get(id);
  if (!task?.session || task.status !== "paused") return false;
  task.session.resume();
  task.status = "running";
  return true;
}

/**
 * 停止研究
 */
export function stopResearch(id: string, reason?: string): boolean {
  const task = runningTasks.get(id);
  if (!task?.session) return false;
  if (task.status !== "running" && task.status !== "paused") return false;
  task.session.stop(reason || "用户手动停止");
  task.status = "stopped";
  return true;
}

/**
 * 更新研究配置
 */
export function updateResearchConfig(
  id: string,
  config: Partial<ResearchConfig>
): boolean {
  const task = runningTasks.get(id);
  if (!task?.session) return false;
  task.session.updateConfig(config);
  return true;
}

/**
 * 添加 SSE 订阅
 */
export function addSubscriber(
  taskId: string,
  callback: (event: string) => void
): () => void {
  if (!subscribers.has(taskId)) {
    subscribers.set(taskId, new Set());
  }
  subscribers.get(taskId)!.add(callback);

  // 返回取消订阅函数
  return () => {
    subscribers.get(taskId)?.delete(callback);
    if (subscribers.get(taskId)?.size === 0) {
      subscribers.delete(taskId);
    }
  };
}

/**
 * 发射 SSE 事件
 */
export function emitEvent(taskId: string, event: string): void {
  const subs = subscribers.get(taskId);
  if (subs) {
    for (const cb of subs) {
      cb(event);
    }
  }
}

/**
 * 创建引擎进度回调（转发到 SSE）
 */
export function createProgressCallback(taskId: string): OnProgressCallback {
  return (event) => {
    emitEvent(taskId, JSON.stringify(event));
  };
}

/**
 * 解析研究目录为任务信息
 */
async function parseResearchDir(
  dirName: string,
  dirPath: string
): Promise<ResearchTask | null> {
  // 从目录名提取日期和主题
  const match = dirName.match(/^(\d{4}-\d{2}-\d{2})-(.+)$/);
  if (!match) return null;

  const [, dateStr, topicSlug] = match;
  const topic = topicSlug.replace(/-/g, " ");

  // 检查是否有 report.md
  const hasReport = await stat(join(dirPath, "report.md"))
    .then(() => true)
    .catch(() => false);

  // 尝试读取统计信息
  let totalSearches: number | undefined;
  let totalSources: number | undefined;
  let rounds: number | undefined;
  let insightCount: number | undefined;
  let purpose: string | undefined;
  let role: string | undefined;

  const rawData = await readFile(
    join(dirPath, "raw-data.json"),
    "utf-8"
  ).catch(() => null);
  if (rawData) {
    const data = JSON.parse(rawData);
    totalSearches = data.totalSearches;
    totalSources = data.totalSources;
    rounds = data.rounds?.length;
    insightCount = data.rounds?.reduce(
      (acc: number, r: { insights: unknown[] }) =>
        acc + (r.insights?.length || 0),
      0
    );
    purpose = data.request?.purpose;
    role = data.request?.role;
  }

  // 检查是否正在运行
  const running = runningTasks.get(dirName);

  return {
    id: dirName,
    topic,
    purpose,
    role,
    status: running?.status || (hasReport ? "completed" : "failed"),
    createdAt: `${dateStr}T00:00:00Z`,
    totalSearches,
    totalSources,
    rounds,
    insightCount,
    cycleCount: running?.session?.cycleCount,
    config: running?.session?.currentConfig,
  };
}
