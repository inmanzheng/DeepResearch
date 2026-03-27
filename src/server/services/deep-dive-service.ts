/**
 * Deep Dive Service — 深入研究管理
 *
 * 基于某条关键发现或洞察，发起一次聚焦的二次深入研究。
 * 复用现有的 ResearchSession 引擎，缩小搜索范围。
 * 结果存储在 research/topics/{parentId}/deep-dives/{diveId}/ 目录下。
 */

import { readdir, readFile, stat, mkdir } from "fs/promises";
import { join, resolve } from "path";
import type {
  DeepDiveTask,
  ResearchRequest,
  ResearchConfig,
  ResearchReport,
  OnProgressCallback,
} from "../../core/types";
import { ResearchSession } from "../../core/engine";

const RESEARCH_DIR = resolve(import.meta.dir, "../../../research/topics");

/** 运行中的深入研究任务 */
const runningDives = new Map<
  string,
  {
    status: "running" | "completed" | "failed";
    session?: ResearchSession;
  }
>();

/** SSE 订阅者（deep-dive 专用） */
const diveSubscribers = new Map<string, Set<(event: string) => void>>();

/**
 * 生成深入研究 ID
 */
function generateDiveId(title: string): string {
  const ts = Date.now();
  const slug = title
    .replace(/[^\w\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 30);
  return `${ts}-${slug}`;
}

/**
 * 获取深入研究列表
 */
export async function listDeepDives(
  researchId: string
): Promise<DeepDiveTask[]> {
  const divesDir = join(RESEARCH_DIR, researchId, "deep-dives");
  const dirs = await readdir(divesDir).catch(() => [] as string[]);
  const tasks: DeepDiveTask[] = [];

  for (const dirName of dirs) {
    const dirPath = join(divesDir, dirName);
    const dirStat = await stat(dirPath).catch(() => null);
    if (!dirStat?.isDirectory()) continue;

    const task = await parseDiveDir(researchId, dirName, dirPath);
    if (task) tasks.push(task);
  }

  // 合并运行中的任务
  for (const [id, info] of runningDives) {
    if (!id.startsWith(`${researchId}/`)) continue;
    const diveId = id.split("/")[1];
    const existing = tasks.find((t) => t.id === diveId);
    if (existing) {
      existing.status = info.status;
    }
  }

  return tasks.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * 获取深入研究详情
 */
export async function getDeepDiveDetail(
  researchId: string,
  diveId: string
): Promise<{
  task: DeepDiveTask;
  report?: ResearchReport;
  reportMd?: string;
  insightsMd?: string;
} | null> {
  const dirPath = join(RESEARCH_DIR, researchId, "deep-dives", diveId);
  const dirStat = await stat(dirPath).catch(() => null);

  const runKey = `${researchId}/${diveId}`;
  if (!dirStat?.isDirectory()) {
    const running = runningDives.get(runKey);
    if (running) {
      return {
        task: {
          id: diveId,
          parentResearchId: researchId,
          sourceType: "key-finding",
          sourceFinding: { title: "", content: "", sources: [] },
          topic: diveId,
          status: running.status,
          createdAt: new Date().toISOString(),
        },
      };
    }
    return null;
  }

  // 读取 meta.json
  let task: DeepDiveTask;
  const metaRaw = await readFile(join(dirPath, "meta.json"), "utf-8").catch(
    () => null
  );
  if (metaRaw) {
    task = JSON.parse(metaRaw);
  } else {
    task = {
      id: diveId,
      parentResearchId: researchId,
      sourceType: "key-finding",
      sourceFinding: { title: "", content: "", sources: [] },
      topic: diveId,
      status: "completed",
      createdAt: new Date().toISOString(),
    };
  }

  // 合并运行时状态
  const running = runningDives.get(runKey);
  if (running) {
    task.status = running.status;
  }

  // 读取报告
  const reportMd = await readFile(join(dirPath, "report.md"), "utf-8").catch(
    () => undefined
  );
  const insightsMd = await readFile(
    join(dirPath, "insights.md"),
    "utf-8"
  ).catch(() => undefined);

  let report: ResearchReport | undefined;
  const rawData = await readFile(
    join(dirPath, "raw-data.json"),
    "utf-8"
  ).catch(() => null);
  if (rawData) {
    report = JSON.parse(rawData);
  }

  return { task, report, reportMd, insightsMd };
}

/**
 * 创建深入研究任务
 */
export async function createDeepDive(
  researchId: string,
  params: {
    sourceType: "key-finding" | "insight";
    title: string;
    content: string;
    sources: string[];
    relevanceScore?: number;
  }
): Promise<DeepDiveTask> {
  const diveId = generateDiveId(params.title);
  const outputDir = join(
    RESEARCH_DIR,
    researchId,
    "deep-dives",
    diveId
  );

  // 读取父研究的 purpose 和 role
  let parentPurpose: string | undefined;
  let parentRole: string | undefined;
  const parentRaw = await readFile(
    join(RESEARCH_DIR, researchId, "raw-data.json"),
    "utf-8"
  ).catch(() => null);
  if (parentRaw) {
    const parentReport = JSON.parse(parentRaw);
    parentPurpose = parentReport.request?.purpose;
    parentRole = parentReport.request?.role;
  }

  // 构建研究主题 — 聚焦于具体发现
  const topic = `深入研究：${params.title}\n\n背景：${params.content.substring(0, 500)}`;

  const task: DeepDiveTask = {
    id: diveId,
    parentResearchId: researchId,
    sourceType: params.sourceType,
    sourceFinding: {
      title: params.title,
      content: params.content,
      sources: params.sources,
      relevanceScore: params.relevanceScore,
    },
    topic: params.title,
    status: "running",
    createdAt: new Date().toISOString(),
  };

  // 保存 meta
  await mkdir(outputDir, { recursive: true });
  await Bun.write(join(outputDir, "meta.json"), JSON.stringify(task, null, 2));

  // 构建 ResearchSession — 聚焦搜索参数
  const request: ResearchRequest = {
    topic,
    purpose: parentPurpose
      ? `${parentPurpose}（聚焦于：${params.title}）`
      : `深入了解「${params.title}」的详细情况`,
    role: parentRole,
    maxRounds: 1,
    maxQueriesPerRound: 10,
    language: "zh",
  };

  const config: ResearchConfig = {
    maxRounds: 1,
    maxQueriesPerRound: 10,
    concurrency: 5,
    cycleIntervalSeconds: 0, // 单次模式
    purpose: request.purpose,
    role: parentRole,
  };

  const runKey = `${researchId}/${diveId}`;
  const onProgress = createDiveProgressCallback(runKey);
  const session = new ResearchSession(request, config, outputDir, {
    verbose: true,
    onProgress,
  });

  runningDives.set(runKey, { status: "running", session });

  // 异步执行
  session
    .run()
    .then(async () => {
      const info = runningDives.get(runKey);
      if (info) info.status = "completed";
      task.status = "completed";
      await Bun.write(
        join(outputDir, "meta.json"),
        JSON.stringify(task, null, 2)
      );
    })
    .catch(async (err) => {
      console.error(`深入研究失败 [${diveId}]:`, err);
      const info = runningDives.get(runKey);
      if (info) info.status = "failed";
      task.status = "failed";
      await Bun.write(
        join(outputDir, "meta.json"),
        JSON.stringify(task, null, 2)
      );
      onProgress({ type: "error", message: err.message });
    });

  return task;
}

/**
 * SSE 订阅
 */
export function addDiveSubscriber(
  runKey: string,
  callback: (event: string) => void
): () => void {
  if (!diveSubscribers.has(runKey)) {
    diveSubscribers.set(runKey, new Set());
  }
  diveSubscribers.get(runKey)!.add(callback);
  return () => {
    diveSubscribers.get(runKey)?.delete(callback);
    if (diveSubscribers.get(runKey)?.size === 0) {
      diveSubscribers.delete(runKey);
    }
  };
}

function emitDiveEvent(runKey: string, event: string): void {
  const subs = diveSubscribers.get(runKey);
  if (subs) {
    for (const cb of subs) {
      cb(event);
    }
  }
}

function createDiveProgressCallback(runKey: string): OnProgressCallback {
  return (event) => {
    emitDiveEvent(runKey, JSON.stringify(event));
  };
}

/**
 * 解析深入研究目录
 */
async function parseDiveDir(
  researchId: string,
  dirName: string,
  dirPath: string
): Promise<DeepDiveTask | null> {
  const metaRaw = await readFile(join(dirPath, "meta.json"), "utf-8").catch(
    () => null
  );
  if (metaRaw) {
    const task = JSON.parse(metaRaw) as DeepDiveTask;
    // 检查是否有 report.md 判断完成状态
    const hasReport = await stat(join(dirPath, "report.md"))
      .then(() => true)
      .catch(() => false);
    if (hasReport && task.status === "running") {
      task.status = "completed";
    }
    return task;
  }

  // 无 meta 时兜底
  const hasReport = await stat(join(dirPath, "report.md"))
    .then(() => true)
    .catch(() => false);

  return {
    id: dirName,
    parentResearchId: researchId,
    sourceType: "key-finding",
    sourceFinding: { title: dirName, content: "", sources: [] },
    topic: dirName,
    status: hasReport ? "completed" : "failed",
    createdAt: new Date().toISOString(),
  };
}
