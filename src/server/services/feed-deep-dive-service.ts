/**
 * Feed Deep Dive Service — 情报深入研究服务
 *
 * 职责：
 * 1. 生成深入研究 Prompt（给 CodeBuddy Skill 执行）
 * 2. 管理深入研究结果（读取 HTML 报告、元数据、索引）
 */

import { readFile, writeFile, mkdir, access } from "fs/promises";
import { join, resolve } from "path";
import type { FeedItem } from "../../core/types";

const DEEP_DIVES_DIR = resolve(
  import.meta.dir,
  "../../../research/feed/deep-dives"
);
const INDEX_FILE = join(DEEP_DIVES_DIR, "index.json");

/** 确保深入研究目录存在 */
async function ensureDeepDivesDir(): Promise<void> {
  await mkdir(DEEP_DIVES_DIR, { recursive: true });
}

/** 生成唯一的深入研究 ID */
function generateDiveId(): string {
  const now = new Date();
  const date = now.toISOString().split("T")[0].replace(/-/g, "");
  const rand = Math.random().toString(36).substring(2, 7);
  return `dive-${date}-${rand}`;
}

// ────────────────────────────────────────────
// Prompt 生成
// ────────────────────────────────────────────

export interface DeepDivePromptResult {
  diveId: string;
  prompt: string;
  feedItem: FeedItem;
}

/**
 * 为单条 FeedItem 生成深入研究 Prompt
 * 用户复制此 Prompt 到 CodeBuddy 聊天框执行
 */
export function generateDeepDivePrompt(
  feedItem: FeedItem,
  projectRoot: string
): DeepDivePromptResult {
  const diveId = generateDiveId();

  const promptJson = {
    skill: "feed-deep-dive",
    version: "1.0",
    feedItem: {
      id: feedItem.id,
      title: feedItem.title,
      url: feedItem.url,
      snippet: feedItem.snippet,
      sourceName: feedItem.sourceName,
      dimension: feedItem.dimension,
      relevanceScore: feedItem.relevanceScore,
      innovationScore: feedItem.innovationScore,
      soWhat: feedItem.soWhat,
      keyFacts: feedItem.keyFacts,
      productIdea: feedItem.productIdea || "",
      prdTitle: feedItem.prdTitle || "",
      difficulty: feedItem.difficulty || "medium",
    },
    config: {
      projectRoot,
      diveId,
    },
  };

  return {
    diveId,
    prompt: JSON.stringify(promptJson, null, 2),
    feedItem,
  };
}

// ────────────────────────────────────────────
// 深入研究结果管理
// ────────────────────────────────────────────

/** 深入研究索引条目 */
export interface DeepDiveIndexEntry {
  id: string;
  feedItemId: string;
  feedItemTitle: string;
  summary: string;
  status: "pending" | "completed" | "failed";
  createdAt: string;
  completedAt?: string;
}

/** 深入研究元数据 */
export interface DeepDiveMetadata {
  id: string;
  feedItemId: string;
  feedItemTitle: string;
  status: string;
  summary: string;
  keyFindings: Array<{ title: string; content: string; importance: number }>;
  actionItems: string[];
  searchCount: number;
  sourceCount: number;
  createdAt: string;
  completedAt: string;
}

/** 读取深入研究索引 */
export async function getDeepDiveIndex(): Promise<DeepDiveIndexEntry[]> {
  await ensureDeepDivesDir();
  const raw = await readFile(INDEX_FILE, "utf-8").catch(() => null);
  if (!raw) return [];
  return JSON.parse(raw) as DeepDiveIndexEntry[];
}

/** 获取单个深入研究的详情 */
export async function getDeepDiveDetail(diveId: string): Promise<{
  metadata: DeepDiveMetadata | null;
  hasReport: boolean;
}> {
  const diveDir = join(DEEP_DIVES_DIR, diveId);
  const metadataFile = join(diveDir, "metadata.json");
  const reportFile = join(diveDir, "report.html");

  let metadata: DeepDiveMetadata | null = null;
  let hasReport = false;

  try {
    const raw = await readFile(metadataFile, "utf-8");
    metadata = JSON.parse(raw) as DeepDiveMetadata;
  } catch {
    // metadata.json 不存在 — 尝试从 index 恢复基本信息
    try {
      const index = await getDeepDiveIndex();
      const entry = index.find((e) => e.id === diveId);
      if (entry) {
        // 构造一个最小化的 metadata 让前端知道状态
        metadata = {
          id: entry.id,
          feedItemId: entry.feedItemId,
          feedItemTitle: entry.feedItemTitle,
          status: entry.status,
          summary: entry.summary,
          keyFindings: [],
          actionItems: [],
          searchCount: 0,
          sourceCount: 0,
          createdAt: entry.createdAt,
          completedAt: entry.completedAt || "",
        };
      }
    } catch {
      // index 也读不到
    }
  }

  try {
    await access(reportFile);
    hasReport = true;
  } catch {
    // report 不存在
  }

  return { metadata, hasReport };
}

/** 获取深入研究的 HTML 报告内容 */
export async function getDeepDiveReport(diveId: string): Promise<string | null> {
  const reportFile = join(DEEP_DIVES_DIR, diveId, "report.html");
  try {
    return await readFile(reportFile, "utf-8");
  } catch {
    return null;
  }
}

/** 创建一个 pending 状态的深入研究记录（用户点击按钮时） */
export async function createPendingDeepDive(
  diveId: string,
  feedItem: FeedItem
): Promise<DeepDiveIndexEntry> {
  await ensureDeepDivesDir();

  // 创建子目录
  const diveDir = join(DEEP_DIVES_DIR, diveId);
  await mkdir(diveDir, { recursive: true });

  const entry: DeepDiveIndexEntry = {
    id: diveId,
    feedItemId: feedItem.id,
    feedItemTitle: feedItem.title,
    summary: `正在等待深入研究：${feedItem.title}`,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  // 更新索引
  const index = await getDeepDiveIndex();
  index.unshift(entry);
  await writeFile(INDEX_FILE, JSON.stringify(index, null, 2), "utf-8");

  return entry;
}
