/**
 * Result Validator — 结果校验器
 *
 * 为每个阶段的 CodeBuddy 返回 JSON 提供 schema 校验函数。
 * 用于 Web APP 端：用户粘贴 JSON 时实时校验格式。
 */

import type {
  ResultPackage,
  PromptStage,
  DecomposeResultData,
  SearchResultData,
  DeepDiveResultData,
  ReportResultData,
  FeedbackResultData,
} from "./types";

/** 校验结果 */
export interface ValidationResult {
  /** 是否校验通过 */
  valid: boolean;
  /** 错误信息列表 */
  errors: string[];
  /** 警告信息列表（非致命） */
  warnings: string[];
  /** 解析后的数据（valid 为 true 时有值） */
  data?: ResultPackage;
}

/**
 * 通用 JSON 解析 — 支持裸 JSON 和代码块包裹
 */
export function parseResultJSON(text: string): { parsed: any | null; error: string | null } {
  const trimmed = text.trim();

  // 尝试直接解析
  try {
    return { parsed: JSON.parse(trimmed), error: null };
  } catch {}

  // 尝试提取代码块内的 JSON
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (codeBlockMatch) {
    try {
      return { parsed: JSON.parse(codeBlockMatch[1].trim()), error: null };
    } catch {}
  }

  // 尝试找到第一个 { 和最后一个 }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    try {
      return { parsed: JSON.parse(trimmed.substring(start, end + 1)), error: null };
    } catch {}
  }

  return { parsed: null, error: "无法解析为有效的 JSON 格式" };
}

/**
 * 校验 ResultPackage 外层结构
 */
function validateWrapper(data: any): string[] {
  const errors: string[] = [];

  if (typeof data !== "object" || data === null) {
    errors.push("结果必须是一个 JSON 对象");
    return errors;
  }

  if (!data.skill || typeof data.skill !== "string") {
    errors.push("缺少 skill 字段（字符串类型）");
  } else if (!data.skill.startsWith("deep-research-")) {
    errors.push(`skill 字段格式不正确: "${data.skill}"，应以 "deep-research-" 开头`);
  }

  if (!data.version) {
    errors.push("缺少 version 字段");
  }

  if (typeof data.success !== "boolean") {
    errors.push("缺少 success 字段（布尔类型）");
  }

  if (!data.data && data.success !== false) {
    errors.push("缺少 data 字段");
  }

  return errors;
}

/**
 * 校验方向分解结果
 */
export function validateDecomposeResult(text: string): ValidationResult {
  const { parsed, error } = parseResultJSON(text);
  if (error || !parsed) {
    return { valid: false, errors: [error || "JSON 解析失败"], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  // 支持两种格式：完整 ResultPackage 或裸 data
  let data = parsed;
  if (parsed.skill) {
    const wrapperErrors = validateWrapper(parsed);
    errors.push(...wrapperErrors);
    data = parsed.data;
  } else if (parsed.dimensions) {
    // 裸 data 格式
    data = parsed;
  }

  if (!data) {
    errors.push("结果数据为空");
    return { valid: false, errors, warnings };
  }

  // 校验 dimensions
  if (!data.dimensions || !Array.isArray(data.dimensions)) {
    errors.push("缺少 dimensions 数组");
  } else {
    if (data.dimensions.length === 0) {
      warnings.push("dimensions 数组为空，建议至少包含 2 个维度");
    }
    data.dimensions.forEach((dim: any, i: number) => {
      if (!dim.name) errors.push(`维度 [${i + 1}] 缺少 name`);
      if (!dim.queries || !Array.isArray(dim.queries)) {
        errors.push(`维度 "${dim.name || i + 1}" 缺少 queries 数组`);
      } else if (dim.queries.length === 0) {
        warnings.push(`维度 "${dim.name}" 没有搜索查询`);
      } else {
        dim.queries.forEach((q: any, j: number) => {
          if (!q.keyword) errors.push(`维度 "${dim.name}" 查询 [${j + 1}] 缺少 keyword`);
          if (!q.source) warnings.push(`维度 "${dim.name}" 查询 "${q.keyword || j + 1}" 缺少 source，将使用默认值`);
        });
      }
    });
  }

  const result: ResultPackage<DecomposeResultData> = parsed.skill ? parsed : {
    skill: "deep-research-decompose",
    version: "1.0",
    taskId: "",
    success: true,
    data: { dimensions: data.dimensions || [] },
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data: errors.length === 0 ? result : undefined,
  };
}

/**
 * 校验搜索结果
 */
export function validateSearchResult(text: string): ValidationResult {
  const { parsed, error } = parseResultJSON(text);
  if (error || !parsed) {
    return { valid: false, errors: [error || "JSON 解析失败"], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  let data = parsed;
  if (parsed.skill) {
    const wrapperErrors = validateWrapper(parsed);
    errors.push(...wrapperErrors);
    data = parsed.data;
  } else if (parsed.items) {
    data = parsed;
  }

  if (!data) {
    errors.push("结果数据为空");
    return { valid: false, errors, warnings };
  }

  // 校验 items
  if (!data.items || !Array.isArray(data.items)) {
    errors.push("缺少 items 数组");
  } else {
    if (data.items.length === 0) {
      warnings.push("搜索结果为空");
    }
    data.items.forEach((item: any, i: number) => {
      if (!item.title) errors.push(`条目 [${i + 1}] 缺少 title`);
      if (!item.url) warnings.push(`条目 "${item.title || i + 1}" 缺少 url`);
      if (typeof item.relevanceScore !== "number") {
        warnings.push(`条目 "${item.title || i + 1}" 缺少 relevanceScore`);
      }
    });
  }

  // rounds 可选
  if (data.rounds && !Array.isArray(data.rounds)) {
    warnings.push("rounds 字段不是数组");
  }

  const result: ResultPackage<SearchResultData> = parsed.skill ? parsed : {
    skill: "deep-research-search",
    version: "1.0",
    taskId: "",
    success: true,
    data: { items: data.items || [], rounds: data.rounds || [] },
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data: errors.length === 0 ? result : undefined,
  };
}

/**
 * 校验深入研究结果
 */
export function validateDeepDiveResult(text: string): ValidationResult {
  const { parsed, error } = parseResultJSON(text);
  if (error || !parsed) {
    return { valid: false, errors: [error || "JSON 解析失败"], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  let data = parsed;
  if (parsed.skill) {
    const wrapperErrors = validateWrapper(parsed);
    errors.push(...wrapperErrors);
    data = parsed.data;
  } else if (parsed.rounds || parsed.insights) {
    data = parsed;
  }

  if (!data) {
    errors.push("结果数据为空");
    return { valid: false, errors, warnings };
  }

  if (!data.rounds && !data.insights) {
    errors.push("至少需要 rounds 或 insights 字段之一");
  }

  if (data.rounds && !Array.isArray(data.rounds)) {
    errors.push("rounds 必须是数组");
  }

  if (data.insights && !Array.isArray(data.insights)) {
    errors.push("insights 必须是数组");
  }

  const result: ResultPackage<DeepDiveResultData> = parsed.skill ? parsed : {
    skill: "deep-research-deep-dive",
    version: "1.0",
    taskId: "",
    success: true,
    data: { rounds: data.rounds || [], insights: data.insights || [] },
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data: errors.length === 0 ? result : undefined,
  };
}

/**
 * 校验报告结果
 */
export function validateReportResult(text: string): ValidationResult {
  const { parsed, error } = parseResultJSON(text);
  if (error || !parsed) {
    return { valid: false, errors: [error || "JSON 解析失败"], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  let data = parsed;
  if (parsed.skill) {
    const wrapperErrors = validateWrapper(parsed);
    errors.push(...wrapperErrors);
    data = parsed.data;
  } else if (parsed.report) {
    data = parsed;
  } else if (parsed.executiveSummary) {
    // 裸报告格式（直接是 report 内容）
    data = { report: parsed };
  }

  if (!data) {
    errors.push("结果数据为空");
    return { valid: false, errors, warnings };
  }

  const report = data.report;
  if (!report) {
    errors.push("缺少 report 对象");
  } else {
    if (!report.executiveSummary) errors.push("报告缺少 executiveSummary（执行摘要）");
    if (!report.keyFindings || !Array.isArray(report.keyFindings)) {
      warnings.push("报告缺少 keyFindings 数组");
    }
    if (!report.actionItems || !Array.isArray(report.actionItems)) {
      warnings.push("报告缺少 actionItems 数组");
    }
  }

  const result: ResultPackage<ReportResultData> = parsed.skill ? parsed : {
    skill: "deep-research-report",
    version: "1.0",
    taskId: "",
    success: true,
    data: { report: data.report || {} },
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data: errors.length === 0 ? result : undefined,
  };
}

/**
 * 校验反馈微调结果（与方向分解结果格式相同）
 */
export function validateFeedbackResult(text: string): ValidationResult {
  return validateDecomposeResult(text);
}

/**
 * 根据阶段自动选择校验函数
 */
export function validateResult(stage: PromptStage, text: string): ValidationResult {
  switch (stage) {
    case "decompose": return validateDecomposeResult(text);
    case "search": return validateSearchResult(text);
    case "deep_dive": return validateDeepDiveResult(text);
    case "report": return validateReportResult(text);
    case "feedback": return validateFeedbackResult(text);
    default:
      return { valid: false, errors: [`未知阶段: ${stage}`], warnings: [] };
  }
}

// ────────────────────────────────────────────
// 信息流搜索结果校验（含扩展字段）
// ────────────────────────────────────────────

/**
 * 校验信息流搜索结果 — 含 innovationScore / productIdea / prdTitle / difficulty 扩展字段
 */
export function validateFeedSearchResult(text: string): ValidationResult {
  const { parsed, error } = parseResultJSON(text);
  if (error || !parsed) {
    return { valid: false, errors: [error || "JSON 解析失败"], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  // 支持两种格式：完整 ResultPackage 或裸 data
  let data = parsed;
  if (parsed.skill) {
    const wrapperErrors = validateWrapper(parsed);
    errors.push(...wrapperErrors);
    data = parsed.data;
  } else if (parsed.items) {
    data = parsed;
  }

  if (!data) {
    errors.push("结果数据为空");
    return { valid: false, errors, warnings };
  }

  // 校验 items
  if (!data.items || !Array.isArray(data.items)) {
    errors.push("缺少 items 数组");
  } else {
    if (data.items.length === 0) {
      warnings.push("搜索结果为空");
    }
    data.items.forEach((item: any, i: number) => {
      const label = item.title || `条目 ${i + 1}`;
      if (!item.title) errors.push(`条目 [${i + 1}] 缺少 title`);
      if (!item.url) warnings.push(`"${label}" 缺少 url`);
      if (typeof item.relevanceScore !== "number") {
        warnings.push(`"${label}" 缺少 relevanceScore`);
      }
      // 信息流扩展字段校验
      if (typeof item.innovationScore !== "number") {
        warnings.push(`"${label}" 缺少 innovationScore（创新性评分）`);
      }
      if (!item.productIdea) {
        warnings.push(`"${label}" 缺少 productIdea（产品方案联想）`);
      }
      if (!item.prdTitle) {
        warnings.push(`"${label}" 缺少 prdTitle（PRD 标题）`);
      }
      if (item.difficulty && !["easy", "medium", "hard"].includes(item.difficulty)) {
        warnings.push(`"${label}" difficulty 值无效: "${item.difficulty}"，应为 easy/medium/hard`);
      }
    });
  }

  // 标准化为 FeedItem 兼容格式
  const normalizedItems = (data.items || []).map((item: any, i: number) => ({
    id: item.id || `feed-${Date.now()}-${i}`,
    title: item.title || "",
    url: item.url || "",
    snippet: item.snippet || "",
    sourceName: item.sourceName || "",
    searchedAt: item.searchedAt || new Date().toISOString(),
    dimension: item.dimension || "",
    relevanceScore: item.relevanceScore ?? 0,
    recommended: item.recommended ?? (item.relevanceScore >= 8 || item.innovationScore >= 8),
    soWhat: item.soWhat || "",
    keyFacts: item.keyFacts || [],
    innovationScore: item.innovationScore ?? 0,
    productIdea: item.productIdea || undefined,
    prdTitle: item.prdTitle || undefined,
    difficulty: item.difficulty || undefined,
    userMark: null,
    batchId: "",
    importedAt: "",
  }));

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data: errors.length === 0
      ? {
          skill: "deep-research-search",
          version: "1.0",
          taskId: "",
          success: true,
          data: { items: normalizedItems, rounds: data.rounds || [] },
        }
      : undefined,
  };
}

/**
 * 校验反馈优化结果 — 含 dimensions + changes
 */
export function validateFeedFeedbackResult(text: string): ValidationResult {
  const { parsed, error } = parseResultJSON(text);
  if (error || !parsed) {
    return { valid: false, errors: [error || "JSON 解析失败"], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  let data = parsed;
  if (parsed.skill) {
    const wrapperErrors = validateWrapper(parsed);
    errors.push(...wrapperErrors);
    data = parsed.data;
  } else if (parsed.dimensions) {
    data = parsed;
  }

  if (!data) {
    errors.push("结果数据为空");
    return { valid: false, errors, warnings };
  }

  // 校验 dimensions
  if (!data.dimensions || !Array.isArray(data.dimensions)) {
    errors.push("缺少 dimensions 数组");
  } else {
    if (data.dimensions.length === 0) {
      warnings.push("dimensions 数组为空");
    }
    data.dimensions.forEach((dim: any, i: number) => {
      if (!dim.name) errors.push(`维度 [${i + 1}] 缺少 name`);
      if (!dim.queries || !Array.isArray(dim.queries)) {
        errors.push(`维度 "${dim.name || i + 1}" 缺少 queries 数组`);
      }
    });
  }

  // changes 可选
  if (data.changes && !Array.isArray(data.changes)) {
    warnings.push("changes 字段不是数组");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data: errors.length === 0
      ? {
          skill: "deep-research-feedback",
          version: "1.0",
          taskId: "",
          success: true,
          data: { dimensions: data.dimensions, changes: data.changes || [] },
        }
      : undefined,
  };
}
