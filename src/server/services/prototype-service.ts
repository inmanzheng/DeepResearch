/**
 * Prototype Service — 可交互原型生成
 *
 * 基于产品设计方案，让 LLM 生成一个单文件 HTML 可交互原型：
 * - 包含完整的 HTML/CSS/JS（内联）
 * - 展示核心功能的页面布局和交互
 * - 可在 iframe 中直接预览
 *
 * 结果存储在 research/topics/{parentId}/prototypes/{protoId}/ 目录下。
 */

import { readdir, readFile, stat, mkdir } from "fs/promises";
import { join, resolve } from "path";
import type {
  Prototype,
  ProductDesign,
  OnProgressCallback,
} from "../../core/types";
import { callLLM } from "../../core/decomposer";

const RESEARCH_DIR = resolve(import.meta.dir, "../../../research/topics");

/** 运行中的原型生成任务 */
const runningPrototypes = new Map<
  string,
  {
    status: "generating" | "completed" | "failed";
  }
>();

/** SSE 订阅者 */
const protoSubscribers = new Map<string, Set<(event: string) => void>>();

/**
 * 生成原型 ID
 */
function generateProtoId(designName: string): string {
  const ts = Date.now();
  const slug = designName
    .replace(/[^\w\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 30);
  return `proto-${ts}-${slug}`;
}

/**
 * 获取某研究下的原型列表
 */
export async function listPrototypes(
  researchId: string
): Promise<Prototype[]> {
  const protosDir = join(RESEARCH_DIR, researchId, "prototypes");
  const dirs = await readdir(protosDir).catch(() => [] as string[]);
  const prototypes: Prototype[] = [];

  for (const dirName of dirs) {
    const dirPath = join(protosDir, dirName);
    const dirStat = await stat(dirPath).catch(() => null);
    if (!dirStat?.isDirectory()) continue;

    const proto = await parseProtoDir(researchId, dirName, dirPath);
    if (proto) prototypes.push(proto);
  }

  // 合并运行中的任务
  for (const [id, info] of runningPrototypes) {
    if (!id.startsWith(`${researchId}/`)) continue;
    const protoId = id.split("/")[1];
    const existing = prototypes.find((p) => p.id === protoId);
    if (existing) {
      existing.status = info.status;
    }
  }

  return prototypes.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * 获取原型详情
 */
export async function getPrototypeDetail(
  researchId: string,
  protoId: string
): Promise<{
  prototype: Prototype;
  htmlContent?: string;
} | null> {
  const dirPath = join(RESEARCH_DIR, researchId, "prototypes", protoId);
  const dirStat = await stat(dirPath).catch(() => null);

  const runKey = `${researchId}/${protoId}`;
  if (!dirStat?.isDirectory()) {
    const running = runningPrototypes.get(runKey);
    if (running) {
      return {
        prototype: {
          id: protoId,
          parentResearchId: researchId,
          productDesignId: "",
          htmlPath: "index.html",
          status: running.status,
          createdAt: new Date().toISOString(),
        },
      };
    }
    return null;
  }

  const metaRaw = await readFile(join(dirPath, "meta.json"), "utf-8").catch(
    () => null
  );
  if (!metaRaw) return null;

  const prototype = JSON.parse(metaRaw) as Prototype;

  // 合并运行时状态
  const running = runningPrototypes.get(runKey);
  if (running) {
    prototype.status = running.status;
  }

  // 读取 HTML 内容
  const htmlContent = await readFile(
    join(dirPath, prototype.htmlPath || "index.html"),
    "utf-8"
  ).catch(() => undefined);

  return { prototype, htmlContent };
}

/**
 * 创建原型
 */
export async function createPrototype(
  researchId: string,
  params: {
    productDesignId: string;
    design: ProductDesign;
  }
): Promise<Prototype> {
  const protoId = generateProtoId(params.design.name);
  const outputDir = join(RESEARCH_DIR, researchId, "prototypes", protoId);
  await mkdir(outputDir, { recursive: true });

  const prototype: Prototype = {
    id: protoId,
    parentResearchId: researchId,
    productDesignId: params.productDesignId,
    htmlPath: "index.html",
    status: "generating",
    createdAt: new Date().toISOString(),
  };

  const runKey = `${researchId}/${protoId}`;
  runningPrototypes.set(runKey, { status: "generating" });

  // 先保存初始 meta
  await Bun.write(
    join(outputDir, "meta.json"),
    JSON.stringify(prototype, null, 2)
  );

  // 异步生成 HTML 原型
  generatePrototype(params.design, outputDir, runKey)
    .then(async () => {
      prototype.status = "completed";
      const info = runningPrototypes.get(runKey);
      if (info) info.status = "completed";
      await Bun.write(
        join(outputDir, "meta.json"),
        JSON.stringify(prototype, null, 2)
      );
      emitProtoEvent(
        runKey,
        JSON.stringify({ type: "prototype_completed", protoId })
      );
    })
    .catch(async (err) => {
      console.error(`原型生成失败 [${protoId}]:`, err);
      prototype.status = "failed";
      const info = runningPrototypes.get(runKey);
      if (info) info.status = "failed";
      await Bun.write(
        join(outputDir, "meta.json"),
        JSON.stringify(prototype, null, 2)
      );
      emitProtoEvent(
        runKey,
        JSON.stringify({ type: "error", message: err.message })
      );
    });

  return prototype;
}

/**
 * 调用 LLM 生成 HTML 原型
 */
async function generatePrototype(
  design: ProductDesign,
  outputDir: string,
  runKey: string
): Promise<void> {
  emitProtoEvent(
    runKey,
    JSON.stringify({ type: "prototype_generating" })
  );

  // 构建功能描述
  const featuresText = design.features
    .map(
      (f) => `- [${f.priority}] ${f.name}: ${f.description}`
    )
    .join("\n");

  const flowsText = design.userFlows
    .map(
      (f) =>
        `### ${f.name}\n${f.steps.map((s, i) => `  ${i + 1}. ${s}`).join("\n")}`
    )
    .join("\n\n");

  const interactionsText = design.interactions
    .map((i) => `- **${i.screen}**: ${i.description}`)
    .join("\n");

  const prompt = `你是一位资深的前端开发工程师和 UI 设计师。基于以下产品设计方案，生成一个可交互的单文件 HTML 原型。

## 产品方案：${design.name}

### 方案概述
${design.overview}

### 核心功能
${featuresText}

### 用户流程
${flowsText}

### 关键交互
${interactionsText}

## 输出要求

生成一个 **完整的单文件 HTML**，要求：

1. **所有代码内联** — CSS 用 <style>，JS 用 <script>，不引入外部资源（除 CDN 字体）
2. **现代 UI 设计** — 使用卡片式布局、圆角、阴影、合适的色彩体系
3. **可交互** — 按钮可点击切换视图、表单可输入、Tab 可切换
4. **响应式** — 适配桌面和移动端
5. **中文界面** — 所有文案用中文
6. **展示核心功能** — 至少展示 P0 级别的所有功能界面
7. **导航** — 如有多个页面/Tab，提供导航切换
8. **占位数据** — 用合理的占位数据展示功能效果

技术要求：
- 使用原生 HTML/CSS/JS，不依赖框架
- CSS 使用 CSS Grid 或 Flexbox 布局
- 配色方案与产品定位匹配
- 字体使用系统字体栈：'PingFang SC', -apple-system, sans-serif

请直接输出完整的 HTML 代码，以 <!DOCTYPE html> 开头，不要包裹在代码块中。`;

  const response = await callLLM(prompt);

  // 提取 HTML 内容
  let html = response;

  // 如果 LLM 输出包裹在代码块中，提取出来
  const codeBlockMatch = response.match(/```(?:html)?\s*\n?([\s\S]*?)\n?```/);
  if (codeBlockMatch) {
    html = codeBlockMatch[1].trim();
  }

  // 确保以 DOCTYPE 开头
  if (!html.trim().toLowerCase().startsWith("<!doctype")) {
    const doctypeIndex = html.indexOf("<!DOCTYPE");
    if (doctypeIndex === -1) {
      const htmlIndex = html.indexOf("<html");
      if (htmlIndex === -1) {
        // 如果完全不像 HTML，包裹一下
        html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${design.name} — 原型预览</title>
</head>
<body>
${html}
</body>
</html>`;
      } else {
        html = `<!DOCTYPE html>\n${html.substring(htmlIndex)}`;
      }
    } else {
      html = html.substring(doctypeIndex);
    }
  }

  await Bun.write(join(outputDir, "index.html"), html);
}

/**
 * 提供静态文件服务的 HTML 内容路径
 */
export function getPrototypeHtmlPath(
  researchId: string,
  protoId: string
): string {
  return join(RESEARCH_DIR, researchId, "prototypes", protoId, "index.html");
}

/**
 * 获取原型 HTML 内容
 */
export async function getPrototypeHTML(
  researchId: string,
  protoId: string
): Promise<string | null> {
  const htmlPath = getPrototypeHtmlPath(researchId, protoId);
  try {
    return await readFile(htmlPath, "utf-8");
  } catch {
    return null;
  }
}

/**
 * SSE 订阅
 */
export const addPrototypeSubscriber = addProtoSubscriber;

export function addProtoSubscriber(
  runKey: string,
  callback: (event: string) => void
): () => void {
  if (!protoSubscribers.has(runKey)) {
    protoSubscribers.set(runKey, new Set());
  }
  protoSubscribers.get(runKey)!.add(callback);
  return () => {
    protoSubscribers.get(runKey)?.delete(callback);
    if (protoSubscribers.get(runKey)?.size === 0) {
      protoSubscribers.delete(runKey);
    }
  };
}

function emitProtoEvent(runKey: string, event: string): void {
  const subs = protoSubscribers.get(runKey);
  if (subs) {
    for (const cb of subs) {
      cb(event);
    }
  }
}

/**
 * 解析原型目录
 */
async function parseProtoDir(
  researchId: string,
  dirName: string,
  dirPath: string
): Promise<Prototype | null> {
  const metaRaw = await readFile(join(dirPath, "meta.json"), "utf-8").catch(
    () => null
  );
  if (!metaRaw) return null;

  const proto = JSON.parse(metaRaw) as Prototype;

  // 检查 HTML 文件是否存在来判断完成状态
  const hasHtml = await stat(join(dirPath, proto.htmlPath || "index.html"))
    .then(() => true)
    .catch(() => false);

  if (hasHtml && proto.status === "generating") {
    proto.status = "completed";
  }

  return proto;
}
