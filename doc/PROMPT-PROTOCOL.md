# DeepResearch Prompt/Result 通信协议

> 定义 Web APP ↔ CodeBuddy 之间的 JSON 数据传递规范。

## 概述

DeepResearch 的 Prompt 模式将研究流程拆分为 5 个阶段，每个阶段：
1. Web APP 生成一段结构化 Prompt（`PromptPackage` 格式）
2. 用户复制到 CodeBuddy 执行
3. CodeBuddy 返回标准化结果（`ResultPackage` 格式）
4. 用户粘贴回 Web APP

## PromptPackage 格式

```typescript
interface PromptPackage {
  /** Skill 标识，标明这段 Prompt 由哪个 Skill 执行 */
  skill: `deep-research-${PromptStage}`;
  /** 协议版本号 */
  version: '1.0';
  /** 任务上下文（跨阶段共享） */
  context: {
    taskId: string;   // 唯一任务 ID
    topic: string;    // 研究主题
    purpose?: string; // 研究目的
    role?: string;    // 研究角色/立场
  };
  /** 阶段特定的载荷（Prompt 正文 + 参数） */
  payload: Record<string, unknown>;
}
```

## ResultPackage 格式

```typescript
interface ResultPackage<T = Record<string, unknown>> {
  /** Skill 标识 */
  skill: `deep-research-${PromptStage}`;
  /** 协议版本号 */
  version: '1.0';
  /** 任务 ID */
  taskId: string;
  /** 执行是否成功 */
  success: boolean;
  /** 阶段特定的结果数据 */
  data: T;
  /** 错误信息（success=false 时） */
  error?: string;
}
```

## 5 个阶段的 Payload 和 Data 定义

### 阶段 1：方向分解（decompose）

**Skill ID**: `deep-research-decompose`

**Prompt Payload**:
```json
{
  "prompt": "完整的 LLM 系统指令文本..."
}
```

**Result Data**:
```json
{
  "dimensions": [
    {
      "name": "维度名称",
      "description": "维度描述",
      "queries": [
        { "keyword": "搜索关键词", "source": "google_news", "lang": "zh", "dimension": "维度名称" }
      ]
    }
  ]
}
```

### 阶段 2：搜索执行（search）

**Skill ID**: `deep-research-search`

**Prompt Payload**:
```json
{
  "dimensions": [...],
  "filterPrompt": "筛选 Prompt 文本...",
  "analyzePrompt": "分析 Prompt 文本..."
}
```

**Result Data**:
```json
{
  "items": [
    {
      "id": "search-1",
      "title": "标题",
      "url": "https://...",
      "snippet": "摘要",
      "sourceName": "Google News",
      "searchedAt": "2026-03-27T10:00:00Z",
      "dimension": "竞品动态",
      "relevanceScore": 8,
      "recommended": true,
      "soWhat": "核心价值概括",
      "keyFacts": ["事实1", "事实2"]
    }
  ],
  "stats": {
    "totalSearched": 80,
    "totalAccepted": 25,
    "totalRejected": 55,
    "acceptRate": 0.31
  }
}
```

### 阶段 3：深入研究（deep_dive）

**Skill ID**: `deep-research-deep-dive`

**Prompt Payload**:
```json
{
  "selectedItems": [...],
  "deepDivePrompt": "深入研究 Prompt 文本..."
}
```

**Result Data**:
```json
{
  "rounds": [
    {
      "round": 1,
      "dimensions": [...],
      "results": [...],
      "insights": [
        {
          "source": { "title": "...", "url": "...", "sourceName": "..." },
          "relevanceScore": 9,
          "soWhat": "洞察总结",
          "keyFacts": ["事实1"],
          "newLeads": ["追踪线索1"]
        }
      ],
      "newLeads": ["汇总线索"]
    }
  ]
}
```

### 阶段 4：报告生成（report）

**Skill ID**: `deep-research-report`

**Prompt Payload**:
```json
{
  "reportPrompt": "报告生成 Prompt 文本...",
  "rounds": [...],
  "totalSearches": 80,
  "totalSources": 25
}
```

**Result Data**:
```json
{
  "report": {
    "request": { "topic": "...", "purpose": "...", "role": "..." },
    "rounds": [...],
    "executiveSummary": "执行摘要...",
    "keyFindings": [
      { "title": "...", "content": "...", "importance": 9, "sources": ["..."] }
    ],
    "competitorMatrix": [
      { "name": "...", "recentMoves": [...], "threatLevel": "high", "notes": "..." }
    ],
    "trends": ["趋势1", "趋势2"],
    "risksAndOpportunities": { "risks": [...], "opportunities": [...] },
    "actionItems": ["行动建议1", "行动建议2"],
    "totalSearches": 80,
    "totalSources": 25,
    "generatedAt": "2026-03-27T12:00:00Z"
  }
}
```

### 阶段 5：反馈微调（feedback）

**Skill ID**: `deep-research-feedback`

**Prompt Payload**:
```json
{
  "feedbackPrompt": "反馈微调 Prompt 文本...",
  "currentDimensions": [...],
  "feedback": "用户反馈文本"
}
```

**Result Data**:
```json
{
  "dimensions": [...],
  "changes": ["变更说明1", "变更说明2"]
}
```

## 状态机

```
创建任务
  → prompt_decompose_ready (展示 Decompose Prompt)
  → awaiting_decompose_result (等待用户粘贴结果)
  → awaiting_direction (用户确认搜索方向)
  → prompt_search_ready (展示 Search Prompt)
  → awaiting_search_result (等待用户粘贴结果)
  → awaiting_selection (用户选择搜索结果)
  → prompt_deepdive_ready (展示 Deep Dive Prompt)
  → awaiting_deepdive_result (等待用户粘贴结果)
  → prompt_report_ready (展示 Report Prompt)
  → awaiting_report_result (等待用户粘贴结果)
  → completed (研究完成，展示报告)
```

## 容错机制

Web APP 的 `ResultImporter` 组件支持以下格式的结果输入：

1. **标准 ResultPackage JSON** — 完整的包装格式
2. **裸 data JSON** — 直接粘贴 `data` 部分（不包含 skill/version/taskId 等外层包装）
3. **代码块包裹** — 被 \`\`\`json ... \`\`\` 包裹的 JSON
4. **混合文本** — 包含 JSON 的文本，自动提取 `{...}` 范围

校验器 `result-validator.ts` 会依次尝试以上格式解析。
