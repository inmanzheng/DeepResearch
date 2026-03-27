# Changelog

本文档记录 DeepResearch 项目的所有重要变更。项目于 2026-03-27 一天内从零构建完成。

---

## [v0.4.0] - 2026-03-27 — 扩展管道 + Web UI

### 新增
- **Deep Dive 服务** — 基于关键发现或洞察卡片发起二次聚焦研究
  - 复用 ResearchSession 引擎，参数缩小为 `maxRounds=1, maxQueriesPerRound=10`
  - 自动继承父研究的 purpose 和 role
  - 4 个 REST 端点 + SSE 进度推送
- **Product Design 服务** — LLM 生成结构化产品设计方案
  - 功能列表按 P0/P1/P2 优先级排序
  - 用户流程、关键交互、预期效果
  - 同时生成 JSON (`design.json`) 和 Markdown (`design.md`) 两种格式
- **Prototype 服务** — LLM 生成单文件 HTML 可交互原型
  - 所有 CSS/JS 内联，可在 iframe 中直接预览
  - HTML 后处理：代码块提取、DOCTYPE 补全、骨架包裹
  - 5 个 REST 端点（含 `/html` 返回原始 HTML）
- **Web UI 前端** — React 18 + Vite + Tailwind + shadcn/ui
  - 3 个页面：研究列表、新建研究、研究详情
  - 10 个业务组件 + 11 个 UI 组件
  - 5 个 Hooks：use-researches, use-sse, use-deep-dive, use-product-design, use-prototype
  - SSE 实时进度展示
  - 报告/洞察/搜索日志 Tab 切换

### 变更
- 路由架构从 2 个模块扩展为 4 个模块，统一挂载在 `/api/researches` 下
- 服务层从 1 个扩展为 4 个，统一采用异步任务 + SSE 推送模式

---

## [v0.3.0] - 2026-03-27 — 持续循环研究 + Web API

### 新增
- **ResearchSession 类** — 持续研究循环控制器
  - `run()` 主循环支持 `cycleIntervalSeconds` 控制循环间隔
  - `pause()` / `resume()` — 暂停/恢复（通过 Promise resolve 唤醒）
  - `stop(reason?)` — 不可恢复的停止
  - `updateConfig(partial)` — 运行中配置热更新（purpose/role 同步到 request）
  - 每轮循环后自动保存报告（5 个文件）
- **Hono HTTP 服务器** — REST API + SSE 实时进度
  - 8 个研究任务端点（CRUD + 生命周期控制）
  - SSE 使用 `streamSSE` + 订阅发布模式
  - CORS 白名单：localhost:5173、localhost:3000
  - 健康检查端点 `/api/health`
- **research-service** — 研究任务管理服务
  - `runningTasks` Map 管理运行中任务
  - `subscribers` Map 管理 SSE 订阅
  - 文件系统扫描 + 运行时状态合并
- **15 种 SSE ProgressEvent 类型**

### 变更
- `runResearch()` 改为 `cycleIntervalSeconds=0` 的 ResearchSession 包装，保持向后兼容

---

## [v0.2.0] - 2026-03-27 — Source Strategy + Filterer

### 新增
- **Source Strategy 信息源策略引擎** (`src/source-strategy/index.ts`)
  - SOURCE_REGISTRY：16 个源的元数据（id, name, bestFor, contentType, langBias）
  - ROLE_STRATEGIES：4 种预置角色策略（产品经理、CTO、投资分析师、运营）
  - `getSourceStrategy()` 角色匹配引擎
  - `buildSourceGuideText()` 生成注入 Prompt 的源描述文本
- **Filterer 角色视角筛选器** (`src/filterer/index.ts`)
  - `filterByRole()` 基于 LLM 的角色视角筛选
  - `BATCH_SIZE = 15` 分批处理
  - 保守回退策略：解析失败/异常/遗漏均默认保留
  - 筛选日志 `filter-log.md` 输出
- **扩展搜索源至 16 个**
  - 新增产品分析类：producthunt, techcrunch, 36kr, github
  - 新增中文社区类：zhihu, weibo, bilibili, xiaohongshu
  - 新增英文社区类：reddit, twitter
- **validateSource 别名标准化**
  - 处理 LLM 返回的非标准源名称
  - 别名映射：`product_hunt` → `producthunt`、`36氪` → `36kr` 等
  - 未知源降级为 `web_search`
- **Decomposer Prompt 增强**
  - 注入角色视角描述 (`focusDescription`)
  - 注入搜索词风格指导 (`queryStyleGuide`)
  - 注入按权重排序的拆解维度
  - 注入推荐信息源列表

### 变更
- PUBLIC_SOURCES 从 6 个扩展到 10 个
- BROWSER_SOURCES 新增 6 个
- `buildDecomposePrompt()` 重构，支持策略动态注入

---

## [v0.1.0] - 2026-03-27 — 初始版本

### 新增
- **核心管道架构** — Decomposer → Searcher → Analyzer → Reporter
- **Decomposer** — LLM 多维度意图拆解
  - extractJSON 三级回退解析
  - callLLM 双协议支持（OpenAI + Anthropic）
  - 文件回退模式（CodeBuddy 交互）
- **Searcher** — opencli-rs 多源并行搜索
  - SOURCE_COMMANDS 映射（6 个 Public 源）
  - 分批并发（默认 5）
  - URL 去重
  - webSearchFallback 兜底链
  - normalizeResult 字段映射
- **Analyzer** — LLM 相关性评分 + 洞察提取
  - relevanceScore ≥ 5 过滤阈值
  - So What 分析 + 关键事实 + 新线索发现
- **Reporter** — LLM 报告合成 + Markdown 渲染
  - Top 20 洞察输入
  - 结构化报告：执行摘要、关键发现、竞品矩阵、趋势、行动建议
  - 失败骨架报告兜底
- **CLI 入口** — `deep-research research <主题> [选项]`
  - 支持 --purpose, --role, --rounds, --queries, --output, --verbose
- **类型系统** — 28+ interface/type 定义
- **输出文件** — report.md, insights.md, search-log.md, raw-data.json
- **依赖极简** — 仅 hono 一个 npm 依赖

### 技术选择
- **运行时**: Bun (TypeScript)
- **搜索工具**: opencli-rs (Rust CLI, 55+ 站点)
- **LLM**: OpenAI / Anthropic / 兼容接口
- **存储**: 文件系统（无数据库）
