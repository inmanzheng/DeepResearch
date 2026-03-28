/**
 * Research Service — 研究任务管理（五阶段流水线）
 *
 * 阶段：decomposing → awaiting_direction → searching → awaiting_selection → deep_diving → reporting → completed
 * 扫描 research/topics/ 目录，构建研究列表，
 * 解析报告文件，管理进行中的研究任务。
 */

import { readdir, readFile, stat } from "fs/promises";
import { join, resolve } from "path";
import type {
  ResearchTask,
  ResearchStatus,
  ResearchReport,
  ResearchConfig,
  SearchResultItem,
  SearchDimension,
  UserSelection,
  OnProgressCallback,
} from "../../core/types";
import { ResearchSession } from "../../core/engine";
import { getScheduleConfig, loadScheduleConfig } from "./schedule-service";

const RESEARCH_DIR = resolve(import.meta.dir, "../../../research/topics");

/** 正在进行的研究任务 */
const runningTasks = new Map<
  string,
  {
    status: ResearchStatus;
    session?: ResearchSession;
    config?: ResearchConfig;
    failedAt?: "searching" | "deep_diving" | "reporting";
    failedReason?: string;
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
  session?: ResearchSession,
  initialStatus: ResearchStatus = "searching"
): void {
  runningTasks.set(id, { status: initialStatus, session });
}

/**
 * 更新任务状态
 */
export function updateTaskStatus(
  id: string,
  status: ResearchStatus,
  extra?: { failedAt?: "searching" | "deep_diving" | "reporting"; failedReason?: string }
): void {
  const task = runningTasks.get(id);
  if (task) {
    task.status = status;
    if (extra?.failedAt) task.failedAt = extra.failedAt;
    if (extra?.failedReason) task.failedReason = extra.failedReason;
  } else {
    runningTasks.set(id, { status, ...extra });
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

// ─── 搜索方向保存/获取 ───

/** 内存中缓存的搜索方向 */
const directionsCache = new Map<string, SearchDimension[]>();

/**
 * 保存 AI 生成的搜索方向
 */
export async function saveDirections(
  taskId: string,
  dimensions: SearchDimension[]
): Promise<void> {
  directionsCache.set(taskId, dimensions);
  // 同时持久化到文件系统
  const { mkdir: mkdirFs } = await import("fs/promises");
  const dirPath = join(RESEARCH_DIR, taskId);
  await mkdirFs(dirPath, { recursive: true });
  await Bun.write(
    join(dirPath, "directions.json"),
    JSON.stringify(dimensions, null, 2)
  );
}

/**
 * 获取 AI 生成的搜索方向（优先内存缓存，回退文件系统）
 */
export async function getDirections(taskId: string): Promise<SearchDimension[] | null> {
  // 优先从内存缓存读取
  const cached = directionsCache.get(taskId);
  if (cached) return cached;

  // 回退：从文件系统读取
  try {
    const filePath = join(RESEARCH_DIR, taskId, "directions.json");
    const raw = await readFile(filePath, "utf-8");
    const dimensions = JSON.parse(raw) as SearchDimension[];
    // 回填内存缓存
    directionsCache.set(taskId, dimensions);
    return dimensions;
  } catch {
    return null;
  }
}

// ─── 五阶段流水线方法 ───

/**
 * 获取搜索结果（阶段二展示用）
 */
export async function getSearchResults(
  taskId: string
): Promise<SearchResultItem[] | null> {
  const filePath = join(RESEARCH_DIR, taskId, "search-results.json");
  const raw = await readFile(filePath, "utf-8").catch(() => null);
  if (!raw) return null;
  return JSON.parse(raw) as SearchResultItem[];
}

/**
 * 保存搜索结果到文件
 */
export async function saveSearchResults(
  taskId: string,
  items: SearchResultItem[]
): Promise<void> {
  const { mkdir: mkdirFs } = await import("fs/promises");
  const dirPath = join(RESEARCH_DIR, taskId);
  await mkdirFs(dirPath, { recursive: true });
  await Bun.write(
    join(dirPath, "search-results.json"),
    JSON.stringify(items, null, 2)
  );
}

/**
 * 提交用户选择，触发深入研究阶段
 */
export async function submitSelection(
  taskId: string,
  selectedIds: string[]
): Promise<{ success: boolean; error?: string }> {
  const task = runningTasks.get(taskId);
  if (!task || task.status !== "awaiting_selection") {
    return { success: false, error: "任务不在等待选择状态" };
  }

  if (!selectedIds || selectedIds.length === 0) {
    return { success: false, error: "请至少选择一条搜索结果" };
  }

  // 读取搜索结果
  const allItems = await getSearchResults(taskId);
  if (!allItems) {
    return { success: false, error: "搜索结果不存在" };
  }

  // 找出用户选择的条目
  const selectedItems = allItems.filter((item) =>
    selectedIds.includes(item.id)
  );
  if (selectedItems.length === 0) {
    return { success: false, error: "未找到匹配的搜索结果" };
  }

  // 保存用户选择
  const selection: UserSelection = {
    selectedIds,
    submittedAt: new Date().toISOString(),
  };
  const dirPath = join(RESEARCH_DIR, taskId);
  await Bun.write(
    join(dirPath, "user-selection.json"),
    JSON.stringify(selection, null, 2)
  );

  // 更新状态为深入研究中
  updateTaskStatus(taskId, "deep_diving");

  // 获取 session 并异步执行深入研究 + 报告生成
  const session = task.session;
  if (!session) {
    return { success: false, error: "研究会话不存在" };
  }

  const onProgress = createProgressCallback(taskId);

  // 异步执行深入研究阶段 → 报告阶段
  (async () => {
    // 阶段二：深入研究
    await session.runDeepDivePhase(selectedItems);
    updateTaskStatus(taskId, "reporting");

    // 阶段三：报告生成
    onProgress({ type: "report_generating" });
    await session.runReportPhase();
    updateTaskStatus(taskId, "completed");
  })().catch((err) => {
    console.error(`深入研究/报告失败 [${taskId}]:`, err);
    const currentStatus = runningTasks.get(taskId)?.status;
    const failedAt = currentStatus === "deep_diving" ? "deep_diving" : "reporting";
    updateTaskStatus(taskId, "failed", {
      failedAt: failedAt as "deep_diving" | "reporting",
      failedReason: err.message,
    });
    onProgress({ type: "error", message: err.message });
  });

  return { success: true };
}

/**
 * 重试失败的阶段
 */
export async function retryFailedPhase(
  taskId: string
): Promise<{ success: boolean; error?: string }> {
  const task = runningTasks.get(taskId);
  if (!task || task.status !== "failed") {
    return { success: false, error: "任务不在失败状态" };
  }

  const failedAt = task.failedAt;
  if (!failedAt) {
    return { success: false, error: "无法确定失败的阶段" };
  }

  const session = task.session;
  if (!session) {
    return { success: false, error: "研究会话不存在" };
  }

  const onProgress = createProgressCallback(taskId);

  if (failedAt === "searching") {
    // 重试搜索阶段
    updateTaskStatus(taskId, "searching");
    (async () => {
      const { items } = await session.runSearchPhase();
      await saveSearchResults(taskId, items);
      updateTaskStatus(taskId, "awaiting_selection");
      onProgress({
        type: "search_phase_done",
        totalResults: items.length,
        recommendedCount: items.filter((i) => i.recommended).length,
      });
    })().catch((err) => {
      updateTaskStatus(taskId, "failed", {
        failedAt: "searching",
        failedReason: err.message,
      });
      onProgress({ type: "error", message: err.message });
    });
  } else if (failedAt === "deep_diving" || failedAt === "reporting") {
    // 重新读取用户选择并重试
    const selectionRaw = await readFile(
      join(RESEARCH_DIR, taskId, "user-selection.json"),
      "utf-8"
    ).catch(() => null);

    if (!selectionRaw) {
      return { success: false, error: "用户选择数据不存在，请重新选择" };
    }

    const selection: UserSelection = JSON.parse(selectionRaw);
    // 重新提交选择
    updateTaskStatus(taskId, "awaiting_selection");
    return submitSelection(taskId, selection.selectedIds);
  }

  return { success: true };
}

/**
 * 解析研究目录为任务信息（支持阶段恢复）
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

  // 检查各阶段文件是否存在
  const hasReport = await stat(join(dirPath, "report.md"))
    .then(() => true)
    .catch(() => false);
  const hasSearchResults = await stat(join(dirPath, "search-results.json"))
    .then(() => true)
    .catch(() => false);
  const hasUserSelection = await stat(join(dirPath, "user-selection.json"))
    .then(() => true)
    .catch(() => false);

  // 根据文件系统状态推断阶段
  let inferredStatus: ResearchStatus = "failed";
  if (hasReport) {
    inferredStatus = "completed";
  } else if (hasUserSelection) {
    inferredStatus = "deep_diving"; // 有选择但没报告，可能是深入研究中断
  } else if (hasSearchResults) {
    inferredStatus = "awaiting_selection"; // 有搜索结果但没选择，等待用户
  }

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

  // 读取调度配置
  const schedule = getScheduleConfig(dirName) || await loadScheduleConfig(dirName);

  return {
    id: dirName,
    topic,
    purpose,
    role,
    status: running?.status || inferredStatus,
    failedAt: running?.failedAt,
    failedReason: running?.failedReason,
    createdAt: `${dateStr}T00:00:00Z`,
    totalSearches,
    totalSources,
    rounds,
    insightCount,
    cycleCount: running?.session?.cycleCount,
    config: running?.session?.currentConfig,
    schedule: schedule || undefined,
  };
}
