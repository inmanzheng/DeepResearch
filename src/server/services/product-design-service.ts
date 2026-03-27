/**
 * Product Design Service — 产品设计方案生成
 *
 * 基于研究报告或深入研究结果，让 LLM 生成一份结构化的产品设计方案：
 * - 核心功能列表（P0/P1/P2 优先级）
 * - 用户流程描述
 * - 关键交互说明
 * - 预期效果
 *
 * 结果存储在 research/topics/{parentId}/product-designs/{designId}/ 目录下。
 */

import { readdir, readFile, stat, mkdir } from "fs/promises";
import { join, resolve } from "path";
import type {
  ProductDesign,
  OnProgressCallback,
} from "../../core/types";
import { callLLM } from "../../core/decomposer";

const RESEARCH_DIR = resolve(import.meta.dir, "../../../research/topics");

/** 运行中的产品设计任务 */
const runningDesigns = new Map<
  string,
  {
    status: "generating" | "completed" | "failed";
  }
>();

/** SSE 订阅者 */
const designSubscribers = new Map<string, Set<(event: string) => void>>();

/**
 * 生成产品设计 ID
 */
function generateDesignId(name: string): string {
  const ts = Date.now();
  const slug = name
    .replace(/[^\w\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 30);
  return `${ts}-${slug}`;
}

/**
 * 获取某研究下的产品设计列表
 */
export async function listProductDesigns(
  researchId: string
): Promise<ProductDesign[]> {
  const designsDir = join(RESEARCH_DIR, researchId, "product-designs");
  const dirs = await readdir(designsDir).catch(() => [] as string[]);
  const designs: ProductDesign[] = [];

  for (const dirName of dirs) {
    const dirPath = join(designsDir, dirName);
    const dirStat = await stat(dirPath).catch(() => null);
    if (!dirStat?.isDirectory()) continue;

    const design = await parseDesignDir(researchId, dirName, dirPath);
    if (design) designs.push(design);
  }

  // 合并运行中的任务
  for (const [id, info] of runningDesigns) {
    if (!id.startsWith(`${researchId}/`)) continue;
    const designId = id.split("/")[1];
    const existing = designs.find((d) => d.id === designId);
    if (existing) {
      existing.status = info.status;
    }
  }

  return designs.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * 获取产品设计详情
 */
export async function getProductDesignDetail(
  researchId: string,
  designId: string
): Promise<ProductDesign | null> {
  const dirPath = join(RESEARCH_DIR, researchId, "product-designs", designId);
  const dirStat = await stat(dirPath).catch(() => null);

  const runKey = `${researchId}/${designId}`;
  if (!dirStat?.isDirectory()) {
    const running = runningDesigns.get(runKey);
    if (running) {
      return {
        id: designId,
        parentResearchId: researchId,
        sourceType: "research",
        sourceId: researchId,
        name: designId,
        overview: "",
        features: [],
        userFlows: [],
        interactions: [],
        expectedOutcomes: [],
        status: running.status,
        createdAt: new Date().toISOString(),
      };
    }
    return null;
  }

  const metaRaw = await readFile(join(dirPath, "design.json"), "utf-8").catch(
    () => null
  );
  if (!metaRaw) return null;

  const design = JSON.parse(metaRaw) as ProductDesign;

  // 合并运行时状态
  const running = runningDesigns.get(runKey);
  if (running) {
    design.status = running.status;
  }

  return design;
}

/**
 * 创建产品设计方案
 */
export async function createProductDesign(
  researchId: string,
  params: {
    sourceType: "research" | "deep-dive";
    sourceId: string;
    name: string;
    context: string; // 从研究报告中提取的关键信息
  }
): Promise<ProductDesign> {
  const designId = generateDesignId(params.name);
  const outputDir = join(
    RESEARCH_DIR,
    researchId,
    "product-designs",
    designId
  );
  await mkdir(outputDir, { recursive: true });

  const design: ProductDesign = {
    id: designId,
    parentResearchId: researchId,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    name: params.name,
    overview: "",
    features: [],
    userFlows: [],
    interactions: [],
    expectedOutcomes: [],
    status: "generating",
    createdAt: new Date().toISOString(),
  };

  const runKey = `${researchId}/${designId}`;
  runningDesigns.set(runKey, { status: "generating" });

  // 异步调用 LLM 生成产品方案
  generateDesign(design, params.context, outputDir, runKey)
    .then(async (result) => {
      Object.assign(design, result);
      design.status = "completed";
      const info = runningDesigns.get(runKey);
      if (info) info.status = "completed";
      await Bun.write(
        join(outputDir, "design.json"),
        JSON.stringify(design, null, 2)
      );
      emitDesignEvent(runKey, JSON.stringify({ type: "design_completed", designId }));
    })
    .catch(async (err) => {
      console.error(`产品设计生成失败 [${designId}]:`, err);
      design.status = "failed";
      const info = runningDesigns.get(runKey);
      if (info) info.status = "failed";
      await Bun.write(
        join(outputDir, "design.json"),
        JSON.stringify(design, null, 2)
      );
      emitDesignEvent(
        runKey,
        JSON.stringify({ type: "error", message: err.message })
      );
    });

  // 先保存初始状态
  await Bun.write(
    join(outputDir, "design.json"),
    JSON.stringify(design, null, 2)
  );

  return design;
}

/**
 * 调用 LLM 生成产品设计方案
 */
async function generateDesign(
  design: ProductDesign,
  context: string,
  outputDir: string,
  runKey: string
): Promise<Partial<ProductDesign>> {
  emitDesignEvent(
    runKey,
    JSON.stringify({ type: "design_generating", designId: design.id })
  );

  const prompt = `你是一位资深的产品经理和产品设计师。基于以下研究背景和关键发现，生成一份完整的产品设计方案。

## 方案名称
${design.name}

## 研究背景与关键发现
${context}

## 输出要求

请严格按以下 JSON 格式输出，不要添加任何其他文字：

{
  "overview": "方案概述（2-3 段），描述产品定位、核心价值、目标用户",
  "features": [
    {
      "name": "功能名称",
      "description": "功能详细描述，包括功能目标、实现思路、关键交互",
      "priority": "P0"
    }
  ],
  "userFlows": [
    {
      "name": "用户流程名称（如：首次使用流程）",
      "steps": ["步骤1", "步骤2", "步骤3"]
    }
  ],
  "interactions": [
    {
      "screen": "页面/场景名称",
      "description": "关键交互说明，包括输入、反馈、过渡动效等"
    }
  ],
  "expectedOutcomes": [
    "预期效果1（量化指标优先）",
    "预期效果2"
  ]
}

要求：
- features 按 P0（核心必须）> P1（重要）> P2（nice to have）优先级排序
- P0 功能 3-5 个，P1 功能 3-5 个，P2 功能 2-3 个
- userFlows 至少 2 个核心用户流程
- interactions 至少 3 个关键页面的交互说明
- expectedOutcomes 至少 3 个可量化的预期效果

只输出 JSON，不要其他文字。`;

  const response = await callLLM(prompt);
  const parsed = extractJSON(response);

  // 同时生成 Markdown 版本
  const designMd = renderDesignMarkdown(design.name, parsed);
  await Bun.write(join(outputDir, "design.md"), designMd);

  return {
    overview: parsed.overview || "",
    features: (parsed.features || []).map((f: any) => ({
      name: f.name || "",
      description: f.description || "",
      priority: f.priority || "P2",
    })),
    userFlows: (parsed.userFlows || []).map((f: any) => ({
      name: f.name || "",
      steps: f.steps || [],
    })),
    interactions: (parsed.interactions || []).map((i: any) => ({
      screen: i.screen || "",
      description: i.description || "",
    })),
    expectedOutcomes: parsed.expectedOutcomes || [],
  };
}

/**
 * 渲染产品设计为 Markdown
 */
function renderDesignMarkdown(name: string, data: any): string {
  let md = `# 📱 产品设计方案：${name}\n\n`;
  md += `> 生成时间: ${new Date().toLocaleString("zh-CN")}\n\n`;

  if (data.overview) {
    md += `## 📋 方案概述\n\n${data.overview}\n\n`;
  }

  if (data.features?.length > 0) {
    md += `## 🚀 核心功能\n\n`;
    const byPriority: Record<string, any[]> = { P0: [], P1: [], P2: [] };
    for (const f of data.features) {
      const p = f.priority || "P2";
      if (!byPriority[p]) byPriority[p] = [];
      byPriority[p].push(f);
    }

    for (const [priority, features] of Object.entries(byPriority)) {
      if (features.length === 0) continue;
      const label =
        priority === "P0"
          ? "🔴 P0 — 核心必须"
          : priority === "P1"
            ? "🟡 P1 — 重要"
            : "🟢 P2 — Nice to Have";
      md += `### ${label}\n\n`;
      for (const f of features) {
        md += `**${f.name}**\n\n${f.description}\n\n`;
      }
    }
  }

  if (data.userFlows?.length > 0) {
    md += `## 🔄 用户流程\n\n`;
    for (const flow of data.userFlows) {
      md += `### ${flow.name}\n\n`;
      flow.steps?.forEach((step: string, i: number) => {
        md += `${i + 1}. ${step}\n`;
      });
      md += "\n";
    }
  }

  if (data.interactions?.length > 0) {
    md += `## 💡 关键交互\n\n`;
    for (const interaction of data.interactions) {
      md += `### ${interaction.screen}\n\n${interaction.description}\n\n`;
    }
  }

  if (data.expectedOutcomes?.length > 0) {
    md += `## 📊 预期效果\n\n`;
    data.expectedOutcomes.forEach((outcome: string, i: number) => {
      md += `${i + 1}. ${outcome}\n`;
    });
    md += "\n";
  }

  return md;
}

/**
 * SSE 订阅
 */
export function addDesignSubscriber(
  runKey: string,
  callback: (event: string) => void
): () => void {
  if (!designSubscribers.has(runKey)) {
    designSubscribers.set(runKey, new Set());
  }
  designSubscribers.get(runKey)!.add(callback);
  return () => {
    designSubscribers.get(runKey)?.delete(callback);
    if (designSubscribers.get(runKey)?.size === 0) {
      designSubscribers.delete(runKey);
    }
  };
}

function emitDesignEvent(runKey: string, event: string): void {
  const subs = designSubscribers.get(runKey);
  if (subs) {
    for (const cb of subs) {
      cb(event);
    }
  }
}

/**
 * 解析产品设计目录
 */
async function parseDesignDir(
  researchId: string,
  dirName: string,
  dirPath: string
): Promise<ProductDesign | null> {
  const metaRaw = await readFile(join(dirPath, "design.json"), "utf-8").catch(
    () => null
  );
  if (!metaRaw) return null;
  return JSON.parse(metaRaw) as ProductDesign;
}

/**
 * 从 LLM 响应中提取 JSON
 */
function extractJSON(text: string): any {
  try {
    return JSON.parse(text);
  } catch {}

  const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {}
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    try {
      return JSON.parse(text.substring(start, end + 1));
    } catch {}
  }

  return {};
}
