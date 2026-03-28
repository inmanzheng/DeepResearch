# DeepResearch 四阶段流水线重构计划

> 版本：v1.0 | 日期：2026-03-27 | 状态：执行中

## 一、项目概述

将 DeepResearch 从"全自动一口气完成"模式改造为**四阶段人机协作流水线**。用户可以在搜索结果出来后介入选择，决定哪些信息值得深入，最终基于深入研究结果输出产品方案或设计方案。整个流程与微信支付业务结合。

## 二、四阶段核心功能

### 阶段一：发布调研任务

- 用户输入研究主题、研究目的、研究角色
- 提交后系统自动进入搜索阶段
- 表单精简，去掉循环模式等高级配置，聚焦核心三要素
- **角色选择卡片化**：角色字段改为可视化角色选择卡片（非下拉菜单），每个角色附带一行描述说明其视角特点（如"产品经理 — 关注竞品动态和用户体验创新"），支持点击选择，也支持自定义输入
- **流程预览引导**：表单上方放轻量级流程示意图（4个步骤 icon + 文字），让用户在创建前就理解接下来的交互流程
- **预估时间提示**：在提交按钮旁提示"搜索通常需要 2-3 分钟，完成后需要您选择感兴趣的内容"

### 阶段二：搜索 + 筛选 + 展示（等待用户选择）

- 系统自动执行：关键词拆解 → 多源并行搜索 → 按调研目的进行 LLM 筛选
- 搜索完成后，将筛选通过的搜索结果和初步洞察以卡片列表形式展示给用户
- 用户可以浏览所有搜索结果，查看每条的标题、摘要、来源、相关性评分
- 流程在此暂停，等待用户选择
- **AI 智能预选推荐**：系统自动预选相关性评分 ≥ 8 的条目（用户可取消），顶部放置 AI 推荐摘要——大幅降低用户决策负担
- **按维度分组展示**：搜索结果按搜索维度（dimension）分组，每组可折叠/展开，标题显示维度名 + 该组结果数 + 已选数
- **卡片设计增强**：相关性评分改为颜色标签（高/中/低）；"So What"分析用高亮引导文字展示；支持 hover 展开详情
- **底部操作栏增强**：显示"已选 N 条（覆盖 M 个维度）"；选择不足 3 条时引导提示；按钮旁增加预估时间
- **空选保护**：未选择任何条目时按钮禁用

### 阶段三：用户选择 → 深入调研 → 输出研究报告

- 用户从阶段二的结果中勾选感兴趣的新闻/洞察（支持多选）
- 提交选择后，系统对选中的内容进行深入研究
- 深入研究完成后生成结构化研究报告
- **逐条进度可视化**：显示每条选中内容的独立研究进度，已完成的条目先展示简要摘要
- **阶段性成果展示**：全部深入研究完成后，先展示"研究摘要预览"，然后自动过渡到报告生成

### 阶段四：输出产品方案 / 设计方案

- 基于研究报告，结合微信支付业务场景
- 用户可选择生成"产品方案"或"设计方案"
- 可进一步生成可交互原型
- **方案生成入口改为引导卡片**：两张解释性卡片（🎯 产品方案 / 🎨 设计方案）附带描述说明
- **方案结果内嵌展示**：在详情页内通过 Tab 或折叠面板展示，保持沉浸感

## 三、交互细节规范

| 交互点 | 规范 |
|--------|------|
| 阶段指示器(Stepper) | 水平四步骤条，当前步骤带动画+预估时间，已完成步骤可点击回看 |
| 搜索等待体验 | 骨架屏加载动画 + 趣味提示文案轮播 |
| 状态转换通知 | 搜索完成时 Toast 通知 |
| 阶段错误恢复 | 每个阶段失败有具体提示 + 重试按钮（不需重建任务） |
| 页面刷新恢复 | 根据 task.status 恢复对应阶段 UI，包括回显搜索结果和用户选择 |

## 四、状态机模型

```mermaid
stateDiagram-v2
    [*] --> searching : 创建任务
    searching --> awaiting_selection : 搜索+筛选完成
    awaiting_selection --> deep_diving : 用户提交选择
    deep_diving --> reporting : 深入研究完成
    reporting --> completed : 报告生成完成
    searching --> failed : 搜索出错
    deep_diving --> failed : 研究出错
    reporting --> failed : 报告生成出错
```

状态值：`searching | awaiting_selection | deep_diving | reporting | completed | failed`

## 五、技术方案

### 5.1 技术栈

- **运行时**: Bun (TypeScript)
- **后端**: Hono (HTTP Server + SSE)
- **前端**: React + React Router + Vite + Tailwind CSS + shadcn/ui
- **LLM**: OpenAI / Anthropic API
- **搜索**: opencli-rs CLI 多源搜索
- **数据持久化**: 文件系统 (research/topics/)

### 5.2 后端改造

**类型系统 (`src/core/types.ts`)**
- `ResearchTask.status` 新增阶段状态
- 新增 `SearchResultItem` 类型（含 `recommended: boolean`，score ≥ 8 自动推荐）
- 新增 `UserSelection` 类型
- `ProgressEvent` 新增 `search_phase_done` 事件

**引擎改造 (`src/core/engine.ts`)**
- 新增 `runSearchPhase()` / `runDeepDivePhase(selectedItems)` / `runReportPhase()`
- 保留 `run()` 向后兼容 CLI

**服务层 (`src/server/services/research-service.ts`)**
- 创建任务只启动搜索阶段
- 搜索结果持久化到 `search-results.json`
- 新增 `submitSelection()` / `getSearchResults()`

**API 路由 (`src/server/routes/research.ts`)**
- `GET /api/researches/:id/search-results`
- `POST /api/researches/:id/select`

**深入研究 (`src/server/services/deep-dive-service.ts`)**
- 支持批量深入研究，从搜索结果出发

### 5.3 前端改造

**类型 (`web/src/types/index.ts`)**
- 同步后端类型变更

**新建页 (`web/src/pages/research-new.tsx`)**
- 精简为主题/目的/角色三字段
- 角色卡片化选择 + 流程预览引导

**详情页 (`web/src/pages/research-detail.tsx`)**
- 阶段式渲染（searching → awaiting_selection → deep_diving → completed）
- 阶段指示器 + 各阶段专属 UI

**新组件**
- `phase-stepper.tsx` — 阶段指示器
- `search-result-selector.tsx` — 搜索结果选择器（AI 预选 + 分组 + 操作栏）

**Hooks (`web/src/hooks/use-researches.ts`)**
- `fetchSearchResults()` / `submitSelection()`

### 5.4 数据流程

```mermaid
flowchart TD
    A[用户发布调研任务] -->|topic + purpose + role| B[搜索阶段]
    B -->|Decompose → Search → Filter → Analyze| C[搜索结果 + 初步洞察]
    C -->|保存 search-results.json| D[等待用户选择]
    D -->|用户勾选感兴趣的条目| E[深入研究阶段]
    E -->|对每条选中内容聚焦搜索| F[汇总深入研究结果]
    F -->|generateReport| G[研究报告]
    G -->|用户点击生成| H[产品方案 / 设计方案]
    H -->|用户点击生成| I[可交互原型]
```

### 5.5 关键类型定义

```typescript
type ResearchStatus =
  | "searching"
  | "awaiting_selection"
  | "deep_diving"
  | "reporting"
  | "completed"
  | "failed";

interface SearchResultItem {
  id: string;
  title: string;
  url: string;
  snippet: string;
  sourceName: string;
  searchedAt: string;
  dimension: string;
  relevanceScore: number;    // 0-10
  recommended: boolean;      // score ≥ 8
  soWhat: string;
  keyFacts: string[];
}

interface UserSelection {
  selectedIds: string[];
  submittedAt: string;
}
```

## 六、文件变更清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `src/core/types.ts` | MODIFY | 新增阶段状态、SearchResultItem、UserSelection 类型 |
| `src/core/engine.ts` | MODIFY | 拆分为三阶段方法，保留 run() 兼容 |
| `src/server/routes/research.ts` | MODIFY | 新增 search-results 和 select 端点 |
| `src/server/services/research-service.ts` | MODIFY | 阶段式任务管理 |
| `src/server/services/deep-dive-service.ts` | MODIFY | 批量深入研究 |
| `web/src/types/index.ts` | MODIFY | 同步类型变更 |
| `web/src/pages/research-new.tsx` | MODIFY | 精简表单 + 角色卡片 |
| `web/src/pages/research-detail.tsx` | MODIFY | 阶段式渲染 |
| `web/src/hooks/use-researches.ts` | MODIFY | 新增 API 函数 |
| `web/src/components/research/phase-stepper.tsx` | NEW | 阶段指示器 |
| `web/src/components/research/search-result-selector.tsx` | NEW | 搜索结果选择器 |

## 七、页面规划摘要

1. **研究列表页** — 待操作提醒条 + 卡片网格 + 行动号召
2. **新建研究页** — 流程预览 + 精简表单 + 角色卡片
3. **研究详情页** — 阶段指示器 + 阶段式内容渲染（核心页面）
4. **产品方案页** — 保持现有 + 原型入口
5. **原型预览页** — 保持现有 iframe

## 八、实现注意事项

1. **向后兼容**：CLI 模式保持全自动流程
2. **SSE 事件扩展**：新增 `search_phase_done` 事件
3. **文件存储扩展**：新增 `search-results.json` 和 `user-selection.json`
4. **性能考量**：搜索结果列表需虚拟滚动或分页
5. **阶段恢复**：通过文件系统状态恢复任务阶段

## 九、执行步骤

1. ✅ 改造后端类型系统和引擎
2. ✅ 改造后端服务层和 API 路由
3. ✅ 更新前端类型定义和 Hooks
4. ✅ 新建前端组件（阶段指示器 + 搜索结果选择器）
5. ✅ 重构前端页面
6. ✅ 更新 README 文档
