# 🚀 部署与运行指南

> 本文档描述 DeepResearch 的环境配置、依赖安装、开发/生产运行方式和常见问题排查。

---

## 1. 系统要求

| 依赖 | 最低版本 | 说明 |
|------|----------|------|
| [Bun](https://bun.sh) | 1.0+ | TypeScript 运行时 |
| [opencli-rs](https://github.com/nashsu/opencli-rs) | - | Rust 多站点搜索 CLI |
| Node.js | 18+ | 仅前端 Web UI 需要 |
| Chrome | - | Browser 模式源需要 |

---

## 2. 快速开始

### 2.1 安装依赖

```bash
# 克隆项目
cd DeepResearch

# 安装后端依赖
bun install

# 安装前端依赖
cd web && npm install && cd ..
```

### 2.2 配置 LLM API

二选一，设置环境变量：

```bash
# 方式 1: OpenAI
export OPENAI_API_KEY=sk-xxx

# 方式 2: Anthropic
export ANTHROPIC_API_KEY=sk-ant-xxx

# 可选：指定模型和 API 地址
export LLM_MODEL=gpt-4o                         # 默认 gpt-4o
export LLM_API_BASE=https://api.openai.com/v1   # 默认 OpenAI
```

**API 协议自动选择**：
- Key 以 `sk-ant-` 开头 或 Base URL 包含 `anthropic` → Anthropic Messages API
- 其他 → OpenAI Chat Completions API

### 2.3 配置 opencli-rs

```bash
# 确保 opencli-rs 二进制在 PATH 中
export OPENCLI_PATH=~/bin/opencli-rs   # 默认路径

# 验证
$OPENCLI_PATH google news "test" --limit 1 --format json
```

### 2.4 运行

```bash
# CLI 单次研究
bun run src/cli.ts research "你的研究主题" \
  --purpose "研究目的" \
  --role "你的角色" \
  --verbose

# 启动 Web API 服务器
bun run dev:server

# 启动 Web 前端开发服务器
bun run dev:web

# 同时启动后端 + 前端
bun run dev:all
```

---

## 3. 运行模式

### 3.1 CLI 模式

```bash
bun run src/cli.ts research <主题> [选项]
```

**特点**：
- 单次模式（`cycleIntervalSeconds = 0`）
- 输出到 `research/topics/{date}-{topic}/`
- 并发固定为 5
- 适合一次性研究

### 3.2 Web API 模式

```bash
bun run dev:server    # http://localhost:3001
```

**特点**：
- 支持单次和持续循环模式
- SSE 实时进度推送
- 暂停/恢复/停止/配置热更新
- REST API + Web UI
- 适合持续监控场景

### 3.3 Web UI 模式

```bash
cd web && npm run dev   # http://localhost:5173
```

**特点**：
- React 18 + Vite + Tailwind + shadcn/ui
- 实时进度展示
- 报告、洞察、搜索日志可视化
- Deep Dive、Product Design、Prototype 一站式操作

---

## 4. npm Scripts

| 命令 | 说明 |
|------|------|
| `bun run dev` | 启动 CLI（需追加参数） |
| `bun run dev:server` | 启动 API 服务器（热重载） |
| `bun run dev:web` | 启动前端开发服务器 |
| `bun run dev:all` | 同时启动 server + web |
| `bun run build` | 构建 CLI 到 dist/cli.js |
| `bun run research` | 快捷运行 CLI research 命令 |

---

## 5. 环境变量一览

| 变量 | 说明 | 默认值 | 必须 |
|------|------|--------|------|
| `OPENAI_API_KEY` | OpenAI API Key | - | 二选一 |
| `ANTHROPIC_API_KEY` | Anthropic API Key | - | 二选一 |
| `LLM_MODEL` | LLM 模型名称 | `gpt-4o` | - |
| `LLM_API_BASE` | API Base URL | `https://api.openai.com/v1` | - |
| `OPENCLI_PATH` | opencli-rs 二进制路径 | `~/bin/opencli-rs` | - |
| `PORT` | API 服务端口 | `3001` | - |

---

## 6. 项目结构

```
DeepResearch/
├── src/                     # 后端 TypeScript 源码
│   ├── cli.ts              # CLI 入口
│   ├── core/               # 核心模块
│   │   ├── types.ts        # 类型定义
│   │   ├── engine.ts       # 研究引擎
│   │   └── decomposer.ts   # 意图拆解 + LLM 调用
│   ├── source-strategy/    # 信息源策略引擎
│   ├── searcher/           # 多源搜索
│   ├── filterer/           # 角色筛选
│   ├── analyzer/           # 分析引擎
│   ├── reporter/           # 报告生成
│   └── server/             # HTTP API
│       ├── routes/         # 4 个路由模块
│       └── services/       # 4 个服务模块
├── web/                    # React 前端
│   └── src/
├── research/               # 研究结果存储
│   └── topics/
├── doc/                    # 技术文档
├── package.json            # 后端依赖（仅 hono）
├── web/package.json        # 前端依赖
└── tsconfig.json           # TypeScript 配置
```

---

## 7. 数据存储

所有研究数据以文件系统存储，**无数据库依赖**：

```
research/topics/{YYYY-MM-DD}-{topic-slug}/
├── report.md              # Markdown 最终报告
├── insights.md            # 按评分排序的洞察卡片
├── search-log.md          # 搜索过程日志
├── filter-log.md          # 筛选日志（含舍弃原因）
├── raw-data.json          # ResearchReport JSON
├── sources/               # 预留
├── deep-dives/
│   └── {timestamp}-{slug}/
│       ├── meta.json
│       ├── report.md
│       ├── insights.md
│       └── raw-data.json
├── product-designs/
│   └── {timestamp}-{slug}/
│       ├── design.json
│       └── design.md
└── prototypes/
    └── proto-{timestamp}-{slug}/
        ├── meta.json
        └── index.html
```

---

## 8. 常见问题排查

### Q: 报错 "未配置 LLM API"

**原因**: 未设置 `OPENAI_API_KEY` 或 `ANTHROPIC_API_KEY` 环境变量。

**解决**:
```bash
export OPENAI_API_KEY=sk-xxx
# 或
export ANTHROPIC_API_KEY=sk-ant-xxx
```

### Q: 搜索结果全为空

**可能原因**:
1. `opencli-rs` 未安装或路径不正确
2. Browser 模式源需要 Chrome 浏览器

**排查**:
```bash
# 检查 opencli-rs 是否可用
$OPENCLI_PATH google news "test" --limit 1 --format json

# 检查路径
echo $OPENCLI_PATH  # 默认 ~/bin/opencli-rs
```

### Q: Browser 模式源搜索失败

**原因**: Reddit、Twitter、知乎等需要 Chrome 浏览器处于运行状态。

**解决**: 启动 Chrome 并确保 opencli-rs 浏览器扩展已安装。不可用时系统会自动 fallback 到 Google News → HackerNews。

### Q: LLM 返回 JSON 解析失败

**不需要处理**。系统内置三级 JSON 回退解析（直接解析 → 代码块提取 → 首尾花括号提取），且各模块有安全默认值。解析失败日志会显示 `⚠️` 警告但不中断流程。

### Q: 前端启动报 CORS 错误

**原因**: API 服务器未启动，或前端端口不在 CORS 白名单中。

**解决**:
```bash
# 确保 API 服务器在运行
bun run dev:server

# 白名单端口: localhost:5173 (Vite) 和 localhost:3000
```

### Q: 如何使用自定义 LLM（如本地部署的模型）

```bash
export LLM_API_BASE=http://localhost:8080/v1    # 本地模型 API
export LLM_MODEL=your-model-name
export OPENAI_API_KEY=dummy                      # 某些本地服务需要占位 Key
```

只要兼容 OpenAI Chat Completions API 格式即可。

---

## 9. 构建

```bash
# 构建 CLI 到 dist/cli.js
bun run build

# 构建后使用
node dist/cli.js research "主题"
```

**TypeScript 配置**:
- Target: ES2022
- Module: ESNext
- Module Resolution: bundler
- Types: bun-types
