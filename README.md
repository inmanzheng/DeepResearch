# DeepResearch — AI 深度研究引擎

> 给一个商业问题，自动拆解研究维度，多源并行搜索，多轮追踪线索，输出可直接用于决策的研究报告。
> 支持**持续循环研究**：不间断追踪行业动态，中途可随时调整参数。

## 快速开始

```bash
# 安装依赖
bun install

# 配置 LLM API（二选一）
export OPENAI_API_KEY=sk-xxx
# 或
export ANTHROPIC_API_KEY=sk-ant-xxx

# 运行研究（单次模式）
bun run src/cli.ts research "监控线上支付行业提升微信支付的线上份额" \
  --purpose "提升微信支付的线上份额" \
  --role "微信支付产品经理" \
  --verbose

# 启动 Web 服务
bun run dev:server   # 后端 API (http://localhost:3001)
cd web && npm run dev # 前端 UI (http://localhost:5173)
```

## 架构

```
用户输入主题 + 目的 + 角色 + 循环配置
        ↓
  ┌─ ResearchSession ────────┐
  │ 持续研究循环控制器         │
  │ 暂停 / 恢复 / 参数更新    │
  └──────────────────────────┘
        ↓ (循环执行)
  ┌─ Decomposer ──────────┐
  │ LLM 多维度拆解          │
  │ → 竞品/技术/市场/政策... │
  │ → 15-30 个搜索查询      │
  └────────────────────────┘
        ↓
  ┌─ Searcher ─────────────┐
  │ opencli-rs 多源并行搜索  │
  │ Google News / HN / BBC  │
  │ arxiv / Wikipedia ...   │
  └────────────────────────┘
        ↓
  ┌─ Filterer ─────────────┐
  │ 角色视角信息筛选         │
  │ 保留相关 / 舍弃噪音      │
  └────────────────────────┘
        ↓
  ┌─ Analyzer ─────────────┐
  │ LLM 相关性评分           │
  │ "So What" 分析          │
  │ 关键事实提取             │
  │ 新线索发现 → 回到搜索    │
  └────────────────────────┘
        ↓ (可迭代多轮)
  ┌─ Reporter ─────────────┐
  │ 执行摘要                │
  │ 关键发现 + 竞品矩阵      │
  │ 趋势分析 + 行动建议      │
  │ → Markdown 报告         │
  └────────────────────────┘
        ↓
  research/topics/<日期>-<主题>/
    ├── report.md       最终报告
    ├── insights.md     洞察卡片
    ├── search-log.md   搜索日志
    ├── filter-log.md   筛选日志
    └── raw-data.json   原始数据
        ↓
  等待循环间隔 → 回到 Decomposer (持续模式)
```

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

## 研究模式

### 单次模式（默认）
执行一轮完整的搜索-分析流程后结束。

### 持续循环模式
设置 `cycleIntervalSeconds > 0` 后启用：
- 每个循环完成后等待指定间隔，再进行下一轮搜索
- **暂停/恢复**：随时暂停研究，调整参数后继续
- **参数热更新**：运行中修改搜索轮数、查询数、角色、目的等参数
- **手动停止**：随时终止循环研究

## Web API

### 创建研究

```bash
# 单次研究
curl -X POST http://localhost:3001/api/researches \
  -H 'Content-Type: application/json' \
  -d '{"topic":"线上支付行业","purpose":"提升微信支付份额","role":"产品经理"}'

# 持续循环研究（每10分钟一轮）
curl -X POST http://localhost:3001/api/researches \
  -H 'Content-Type: application/json' \
  -d '{"topic":"线上支付行业","cycleIntervalSeconds":600}'
```

### 控制研究

```bash
# 暂停
curl -X POST http://localhost:3001/api/researches/{id}/pause

# 恢复
curl -X POST http://localhost:3001/api/researches/{id}/resume

# 停止
curl -X POST http://localhost:3001/api/researches/{id}/stop

# 更新参数（运行中随时调整）
curl -X PUT http://localhost:3001/api/researches/{id}/config \
  -H 'Content-Type: application/json' \
  -d '{"maxRounds":3,"role":"CTO","cycleIntervalSeconds":1800}'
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

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `OPENAI_API_KEY` | OpenAI API Key | - |
| `ANTHROPIC_API_KEY` | Anthropic API Key | - |
| `LLM_MODEL` | 模型名称 | gpt-4o |
| `LLM_API_BASE` | API Base URL | https://api.openai.com/v1 |
| `OPENCLI_PATH` | opencli-rs 路径 | ~/bin/opencli-rs |

## 技术栈

- **运行时**: Bun (TypeScript)
- **搜索引擎**: opencli-rs (Rust CLI, 55+ 站点)
- **LLM**: OpenAI / Anthropic / 兼容接口
- **Web 框架**: Hono (后端) + React + Vite (前端)
- **输出**: Markdown + JSON

## License

MIT
