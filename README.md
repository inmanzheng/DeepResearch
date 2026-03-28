# DeepResearch — AI 深度研究引擎

> 给一个商业问题，AI 自动搜索筛选，**你来选择感兴趣的方向**，深入研究后输出可直接用于决策的研究报告和产品方案。
> 四阶段人机协作：发布任务 → 搜索筛选 → 选择深入研究 → 输出报告。

## 快速开始

```bash
# 安装依赖
bun install

# 配置 LLM API（三选一）
export OPENAI_API_KEY=sk-xxx
# 或
export ANTHROPIC_API_KEY=sk-ant-xxx
# 或（通义千问）
export DASHSCOPE_API_KEY=sk-xxx

# CLI 模式（全自动）
bun run src/cli.ts research "监控线上支付行业提升微信支付的线上份额" \
  --purpose "提升微信支付的线上份额" \
  --role "微信支付产品经理" \
  --verbose

# 启动 Web 服务（推荐，支持人机协作）
bun run dev:server   # 后端 API (http://localhost:3001)
cd web && npm run dev # 前端 UI (http://localhost:5173)
```

## 四阶段流水线

```
阶段 1: 发布调研任务
   用户输入主题 + 目的 + 角色
        ↓
阶段 2: AI 搜索筛选（自动执行）
   ┌─ Decomposer → 多维度拆解 ──┐
   │ Searcher → 多源并行搜索      │
   │ Filterer → 角色视角筛选      │
   │ Analyzer → 洞察提取          │
   └──────────────────────────────┘
        ↓ 搜索结果 + 初步洞察
   → 暂停，等待用户选择
        ↓
阶段 3: 用户选择 → 深入研究
   用户勾选感兴趣的搜索结果
   → 系统对选中内容逐条深入研究
   → 汇总生成结构化研究报告
        ↓
阶段 4: 输出产品方案 / 设计方案
   基于研究报告 + 微信支付业务场景
   → 产品方案（P0/P1/P2 优先级）
   → 可交互原型
```

### 状态机

```
创建任务 → searching → awaiting_selection → deep_diving → reporting → completed
              ↓              ↓                   ↓            ↓
            failed         failed              failed       failed
```

每个失败状态支持**原地重试**，无需重建任务。

## 搜索源

基于 [opencli-rs](https://github.com/nashsu/opencli-rs) 的多源搜索能力：

| 源 | 模式 | 适用场景 |
|----|------|----------|
| Google News | Public* | 新闻、时事、行业动态 |
| HackerNews | Public | 科技、创业、开源 |
| arXiv | Public | 学术论文、技术研究 |
| Wikipedia | Public | 百科知识、概念定义 |
| Bloomberg | Public* | 金融、商业新闻 |
| BBC | Public | 国际新闻 |
| Reddit | Browser | 社区讨论、用户反馈 |
| Twitter/X | Browser | 实时动态、KOL 观点 |
| 知乎 | Browser | 中文深度讨论 |
| 微博 | Browser | 中文时事热点 |

*部分 Public 模式命令可能也需要浏览器扩展

## Web API

### 创建研究

```bash
curl -X POST http://localhost:3001/api/researches \
  -H 'Content-Type: application/json' \
  -d '{"topic":"线上支付行业","purpose":"提升微信支付份额","role":"产品经理"}'
```

### 获取搜索结果（阶段2完成后）

```bash
curl http://localhost:3001/api/researches/{id}/search-results
```

### 提交用户选择 → 启动深入研究

```bash
curl -X POST http://localhost:3001/api/researches/{id}/select \
  -H 'Content-Type: application/json' \
  -d '{"selectedIds":["item-1","item-2","item-3"]}'
```

### 重试失败阶段

```bash
curl -X POST http://localhost:3001/api/researches/{id}/retry
```

### 实时进度（SSE）

```bash
curl http://localhost:3001/api/researches/{id}/progress
# 事件类型: round_start, decompose_done, search_progress, filter_done,
#          analysis_done, search_phase_done, deep_dive_item_start,
#          deep_dive_item_done, deep_dive_phase_done, report_generating, report_ready
```

## CLI 选项

```
deep-research research <主题> [选项]

  --purpose, -p    研究目的
  --role, -r       你的角色/立场
  --rounds, -n     搜索迭代轮数 (默认: 2)
  --queries, -q    每轮最大搜索词数 (默认: 20)
  --output, -o     输出目录
  --verbose, -v    详细日志
```

> CLI 模式保持全自动流程，适合脚本化调用。Web 模式支持四阶段人机协作。

## 数据存储

```
research/topics/<日期>-<主题>/
  ├── report.md           最终研究报告
  ├── insights.md         洞察卡片
  ├── search-log.md       搜索日志
  ├── filter-log.md       筛选日志
  ├── raw-data.json       原始数据
  ├── search-results.json 搜索结果（供用户选择）
  └── user-selection.json 用户选择记录
```

服务重启后通过检查文件存在性自动恢复任务所处阶段。

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `OPENAI_API_KEY` | OpenAI API Key | - |
| `ANTHROPIC_API_KEY` | Anthropic API Key | - |
| `DASHSCOPE_API_KEY` | 通义千问 DashScope API Key | - |
| `LLM_MODEL` | 模型名称 | gpt-4o (千问默认 qwen-plus) |
| `LLM_API_BASE` | API Base URL | 自动检测 |
| `OPENCLI_PATH` | opencli-rs 路径 | ~/bin/opencli-rs |

## 技术栈

- **运行时**: Bun (TypeScript)
- **搜索引擎**: opencli-rs (Rust CLI, 55+ 站点)
- **LLM**: OpenAI / Anthropic / 通义千问(DashScope) / 兼容接口
- **Web 后端**: Hono (HTTP Server + SSE)
- **Web 前端**: React + React Router + Vite + Tailwind CSS + shadcn/ui
- **输出**: Markdown + JSON
- **持久化**: 文件系统 (research/topics/)

## License

MIT
