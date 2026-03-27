# 📡 API 参考

> 本文档覆盖 DeepResearch 的完整 API 接口：21 个 REST 端点、CLI 命令、环境变量和 SSE 事件。

---

## 1. REST API 概览

**Base URL**: `http://localhost:3001`

### 1.1 研究任务 (8 个端点)

| # | 方法 | 路径 | 说明 |
|---|------|------|------|
| 1 | GET | `/api/researches` | 获取研究列表 |
| 2 | GET | `/api/researches/:id` | 获取研究详情 |
| 3 | POST | `/api/researches` | 新建研究任务 |
| 4 | POST | `/api/researches/:id/pause` | 暂停研究 |
| 5 | POST | `/api/researches/:id/resume` | 恢复研究 |
| 6 | POST | `/api/researches/:id/stop` | 停止研究 |
| 7 | PUT | `/api/researches/:id/config` | 更新研究配置 |
| 8 | GET | `/api/researches/:id/progress` | SSE 进度流 |

### 1.2 深入研究 (4 个端点)

| # | 方法 | 路径 | 说明 |
|---|------|------|------|
| 9 | GET | `/api/researches/:researchId/deep-dives` | 获取深入研究列表 |
| 10 | GET | `/api/researches/:researchId/deep-dives/:diveId` | 获取深入研究详情 |
| 11 | POST | `/api/researches/:researchId/deep-dives` | 创建深入研究 |
| 12 | GET | `/api/researches/:researchId/deep-dives/:diveId/progress` | SSE 进度流 |

### 1.3 产品设计 (4 个端点)

| # | 方法 | 路径 | 说明 |
|---|------|------|------|
| 13 | GET | `/api/researches/:researchId/product-designs` | 获取产品设计列表 |
| 14 | GET | `/api/researches/:researchId/product-designs/:designId` | 获取产品设计详情 |
| 15 | POST | `/api/researches/:researchId/product-designs` | 创建产品设计方案 |
| 16 | GET | `/api/researches/:researchId/product-designs/:designId/progress` | SSE 进度流 |

### 1.4 可交互原型 (5 个端点)

| # | 方法 | 路径 | 说明 |
|---|------|------|------|
| 17 | GET | `/api/researches/:researchId/prototypes` | 获取原型列表 |
| 18 | GET | `/api/researches/:researchId/prototypes/:prototypeId` | 获取原型详情 |
| 19 | POST | `/api/researches/:researchId/prototypes` | 创建原型 |
| 20 | GET | `/api/researches/:researchId/prototypes/:prototypeId/html` | 获取原型 HTML |
| 21 | GET | `/api/researches/:researchId/prototypes/:prototypeId/progress` | SSE 进度流 |

### 1.5 系统

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/health` | 健康检查 |

---

## 2. 端点详细说明

### 2.1 GET /api/researches — 研究列表

**响应**:

```json
{
  "data": [
    {
      "id": "2026-03-27-线上支付行业-微信支付份额",
      "topic": "线上支付行业 微信支付份额",
      "purpose": "提升微信支付份额",
      "role": "产品经理",
      "status": "completed",
      "createdAt": "2026-03-27T00:00:00Z",
      "totalSearches": 156,
      "totalSources": 89,
      "rounds": 2,
      "insightCount": 32,
      "cycleCount": 1,
      "config": { ... }
    }
  ]
}
```

**状态值**: `running` | `completed` | `failed` | `paused` | `stopped`

### 2.2 GET /api/researches/:id — 研究详情

**响应**:

```json
{
  "data": {
    "task": { ... },
    "report": { ... },        // ResearchReport JSON（如已完成）
    "reportMd": "# ...",       // Markdown 报告
    "insightsMd": "# ...",     // 洞察卡片 Markdown
    "searchLogMd": "# ..."     // 搜索日志 Markdown
  }
}
```

### 2.3 POST /api/researches — 新建研究

**请求体**:

```json
{
  "topic": "线上支付行业",
  "purpose": "提升微信支付份额",
  "role": "产品经理",
  "maxRounds": 2,
  "maxQueriesPerRound": 20,
  "cycleIntervalSeconds": 0
}
```

| 字段 | 类型 | 必须 | 默认值 | 说明 |
|------|------|------|--------|------|
| `topic` | string | ✅ | - | 研究主题 |
| `purpose` | string | - | - | 研究目的 |
| `role` | string | - | - | 角色/立场 |
| `maxRounds` | number | - | 2 | 每个循环的搜索轮数 |
| `maxQueriesPerRound` | number | - | 20 | 每轮最大搜索词数 |
| `cycleIntervalSeconds` | number | - | 0 | 循环间隔（0=单次模式） |

**响应** (201):

```json
{
  "data": {
    "taskId": "2026-03-27-线上支付行业",
    "status": "running",
    "config": {
      "maxRounds": 2,
      "maxQueriesPerRound": 20,
      "concurrency": 5,
      "cycleIntervalSeconds": 0
    }
  }
}
```

**任务 ID 生成规则**: `${YYYY-MM-DD}-${topic.slug.substring(0,40)}`

### 2.4 POST /api/researches/:id/pause — 暂停

**前置条件**: `status === "running"`

**响应**: `{ "data": { "status": "paused" } }`

**错误** (400): `{ "error": "无法暂停，研究不在运行状态" }`

### 2.5 POST /api/researches/:id/resume — 恢复

**前置条件**: `status === "paused"`

**响应**: `{ "data": { "status": "running" } }`

### 2.6 POST /api/researches/:id/stop — 停止

**前置条件**: `status === "running"` 或 `"paused"`

**请求体** (可选):

```json
{ "reason": "已获取足够信息" }
```

**响应**: `{ "data": { "status": "stopped" } }`

### 2.7 PUT /api/researches/:id/config — 更新配置

**请求体** (部分更新):

```json
{
  "maxRounds": 3,
  "role": "CTO",
  "cycleIntervalSeconds": 1800
}
```

| 可更新字段 | 类型 | 说明 |
|-----------|------|------|
| `maxRounds` | number | 搜索轮数 |
| `maxQueriesPerRound` | number | 每轮搜索词数 |
| `concurrency` | number | 并发数 |
| `cycleIntervalSeconds` | number | 循环间隔 |
| `purpose` | string | 研究目的（同步到 request） |
| `role` | string | 角色（同步到 request） |

**响应**: `{ "data": { "config": { ... } } }`

### 2.8 GET /api/researches/:id/progress — SSE 进度流

**协议**: Server-Sent Events (SSE)

**初始事件**:
```
data: {"type":"connected","taskId":"..."}
```

**后续事件**: 见 [第 5 节 SSE 事件类型](#5-sse-事件类型)

### 2.9 POST /api/researches/:researchId/deep-dives — 创建深入研究

**请求体**:

```json
{
  "sourceType": "key-finding",
  "title": "微信支付刷掌支付方案",
  "content": "基于关键发现的详细内容...",
  "sources": ["https://..."],
  "relevanceScore": 9
}
```

| 字段 | 类型 | 必须 | 说明 |
|------|------|------|------|
| `sourceType` | `"key-finding"` \| `"insight"` | ✅ | 触发来源 |
| `title` | string | ✅ | 标题 |
| `content` | string | ✅ | 内容 |
| `sources` | string[] | ✅ | 来源 URL 列表 |
| `relevanceScore` | number | - | 洞察评分（insight 类型时） |

**深入研究参数**: `maxRounds=1, maxQueriesPerRound=10`（比主研究更聚焦）

### 2.10 POST /api/researches/:researchId/product-designs — 创建产品设计

**请求体**:

```json
{
  "sourceType": "research",
  "sourceId": "2026-03-27-线上支付行业",
  "name": "微信支付智能收银台方案"
}
```

### 2.11 POST /api/researches/:researchId/prototypes — 创建原型

**请求体**:

```json
{
  "productDesignId": "1711526400000-微信支付智能收银台方案"
}
```

### 2.12 GET .../prototypes/:prototypeId/html — 获取原型 HTML

**响应**: `Content-Type: text/html`，可直接用于 iframe 渲染。

### 2.13 GET /api/health — 健康检查

**响应**:

```json
{
  "status": "ok",
  "service": "deep-research-api",
  "version": "0.1.0"
}
```

---

## 3. CLI 命令

```
deep-research research <主题> [选项]
```

### 选项

| 选项 | 短选项 | 类型 | 默认值 | 说明 |
|------|--------|------|--------|------|
| `--purpose` | `-p` | string | - | 研究目的 |
| `--role` | `-r` | string | - | 角色/立场 |
| `--rounds` | `-n` | number | 2 | 搜索迭代轮数 |
| `--queries` | `-q` | number | 20 | 每轮最大搜索词数 |
| `--output` | `-o` | string | 自动生成 | 输出目录 |
| `--verbose` | `-v` | boolean | false | 详细日志 |
| `--help` | `-h` | - | - | 显示帮助 |

### 示例

```bash
# 基础用法
bun run src/cli.ts research "监控线上支付行业提升微信支付的线上份额"

# 完整用法
bun run src/cli.ts research "监控线上支付行业" \
  --purpose "提升微信支付的线上份额" \
  --role "微信支付产品经理" \
  --rounds 3 \
  --verbose

# 科技趋势研究
bun run src/cli.ts research "AI Agent 2026 技术栈趋势" \
  --purpose "选择团队技术方向" \
  --role "CTO"
```

---

## 4. 环境变量

| 变量 | 说明 | 默认值 | 必须 |
|------|------|--------|------|
| `OPENAI_API_KEY` | OpenAI API Key | - | 二选一 |
| `ANTHROPIC_API_KEY` | Anthropic API Key | - | 二选一 |
| `LLM_MODEL` | LLM 模型名称 | `gpt-4o` | - |
| `LLM_API_BASE` | API Base URL | `https://api.openai.com/v1` | - |
| `OPENCLI_PATH` | opencli-rs 二进制路径 | `~/bin/opencli-rs` | - |
| `PORT` | API 服务端口 | `3001` | - |
| `HOME` | 用户主目录（系统变量） | 系统值 | - |
| `PATH` | 系统 PATH（系统变量） | 系统值 | - |

### API 协议自动选择

```
if key.startsWith("sk-ant-") || base.includes("anthropic"):
  → Anthropic Messages API
else:
  → OpenAI Chat Completions API
```

---

## 5. SSE 事件类型

所有 SSE 事件通过 `GET .../progress` 端点推送，格式为 `data: JSON`。

### 5.1 管道进度事件

| 事件类型 | 触发时机 | 关键字段 |
|----------|----------|----------|
| `round_start` | 开始新一轮搜索 | `round: number`, `totalRounds: number` |
| `decompose_done` | 意图拆解完成 | `dimensions: number`, `queries: number` |
| `search_progress` | 单个搜索查询完成 | `completed: number`, `total: number`, `keyword: string` |
| `search_collected` | 本轮搜索全部完成 | `totalResults: number` |
| `filter_done` | 角色筛选完成 | `accepted: number`, `rejected: number`, `acceptRate: number` |
| `analysis_done` | 分析完成 | `insights: number` |
| `report_ready` | 报告生成完成 | `taskId: string` |

### 5.2 循环控制事件

| 事件类型 | 触发时机 | 关键字段 |
|----------|----------|----------|
| `cycle_start` | 新循环开始 | `cycle: number`, `config: ResearchConfig` |
| `cycle_complete` | 循环完成 | `cycle: number`, `totalSearches: number`, `totalInsights: number` |
| `cycle_waiting` | 等待下一轮 | `cycle: number`, `nextCycleIn: number` |

### 5.3 生命周期事件

| 事件类型 | 触发时机 | 关键字段 |
|----------|----------|----------|
| `paused` | 已暂停 | `cycle: number` |
| `resumed` | 已恢复 | `cycle: number` |
| `config_updated` | 配置已更新 | `config: ResearchConfig` |
| `stopped` | 已停止 | `cycle: number`, `reason: string` |
| `error` | 出错 | `message: string` |

### 5.4 SSE 连接示例

```javascript
const evtSource = new EventSource('/api/researches/2026-03-27-支付/progress');
evtSource.onmessage = (e) => {
  const event = JSON.parse(e.data);
  switch (event.type) {
    case 'search_progress':
      console.log(`搜索进度: ${event.completed}/${event.total}`);
      break;
    case 'report_ready':
      console.log('报告已生成');
      evtSource.close();
      break;
  }
};
```

---

## 6. 错误响应格式

所有错误返回统一格式：

```json
{
  "error": "错误描述信息"
}
```

| HTTP 状态码 | 场景 |
|------------|------|
| 400 | 参数缺失、状态不允许操作 |
| 404 | 资源不存在 |
