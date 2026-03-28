# 🔍 搜索能力分析：Web APP vs 本地 AI 工具

> **面向读者**：非技术背景 / 刚接触项目的新人
>
> **核心问题**：我们的 Web APP 搜索能力和 CodeBuddy/Cursor 这类本地 AI 工具相比，有什么差距？能不能让两者配合起来？

---

## 1. 先搞懂：我们的 Web APP 搜索是怎么工作的？

想象你要研究一个课题，比如「东南亚支付市场现状」。我们的系统会像一个 **研究助理团队** 一样工作：

```
你（用户）
  │
  │ ① 输入课题
  ▼
┌─────────────────────────────────────────────────┐
│           DeepResearch Web APP                   │
│                                                  │
│  🧠 AI 拆解师  →  拆成多个搜索维度               │
│                    (竞品分析、市场规模、用户画像)  │
│                                                  │
│  🔍 搜索引擎   →  去 17 个平台搜索               │
│                    (Google、知乎、Reddit...)       │
│                                                  │
│  🎯 筛选专家   →  从你的角色出发筛选有价值的内容   │
│                                                  │
│  📊 分析师     →  给每条结果打分 + 提炼洞察       │
│                                                  │
│  📝 报告员     →  生成结构化研究报告              │
└─────────────────────────────────────────────────┘
```

### 搜索的底层原理

我们的搜索引擎内部用的是一个叫 **`opencli-rs`** 的工具（用 Rust 语言写的命令行程序），它有两种工作模式：

```mermaid
graph LR
    subgraph 搜索引擎
        A["opencli-rs"] --> B["📡 Public 模式<br/>直接调接口"]
        A --> C["🌐 Browser 模式<br/>需要 Chrome 浏览器"]
    end

    B --> D["Google News"]
    B --> E["arXiv"]
    B --> F["Hacker News"]
    B --> G["Wikipedia"]
    B --> H["Bloomberg"]
    B --> I["BBC"]
    B --> J["Product Hunt"]
    B --> K["TechCrunch"]
    B --> L["36氪"]
    B --> M["GitHub"]

    C --> N["Reddit"]
    C --> O["Twitter/X"]
    C --> P["知乎"]
    C --> Q["微博"]
    C --> R["B站"]
    C --> S["小红书"]

    style B fill:#4CAF50,color:#fff
    style C fill:#FF9800,color:#fff
```

**关键区别**：
- **Public 模式（绿色）**：像打电话一样，直接请求平台的公开接口，不需要浏览器 ✅
- **Browser 模式（橙色）**：需要打开一个真实的 Chrome 浏览器来模拟人类操作 ⚠️

---

## 2. 问题出在哪？

### 🚨 核心痛点：Browser 模式在服务器上跑不起来

当你把 Web APP 部署到服务器上（比如云服务器）时：

```mermaid
graph TB
    subgraph 本地开发["✅ 在你电脑上"]
        L1["Public 模式 → 10 个平台"] --> L2["正常工作 ✅"]
        L3["Browser 模式 → 6 个平台"] --> L4["正常工作 ✅<br/>（因为你电脑有 Chrome）"]
    end

    subgraph 服务器部署["❌ 部署到服务器后"]
        S1["Public 模式 → 10 个平台"] --> S2["正常工作 ✅"]
        S3["Browser 模式 → 6 个平台"] --> S4["❌ 失败！<br/>服务器没有 Chrome<br/>也没有你的登录账号"]
        S4 --> S5["自动降级到<br/>Google News 兜底"]
    end

    style L4 fill:#4CAF50,color:#fff
    style S4 fill:#F44336,color:#fff
    style S5 fill:#FF9800,color:#fff
```

**简单说**：部署后，知乎、微博、小红书、Reddit、Twitter、B站 这 6 个需要浏览器的平台就全废了。

---

## 3. 对比：Web APP 搜索 vs CodeBuddy/Cursor 搜索

### 📋 完整能力对比表

| 能力 | Web APP（我们） | CodeBuddy / Cursor | 谁更强 |
|------|:---:|:---:|:---:|
| **不需要登录的平台搜索**<br/>Google News、arXiv、HN 等 | ✅ 强<br/>10 个平台并行 | ✅ 强<br/>web_fetch 调用 | 🟰 持平 |
| **需要登录的社交平台**<br/>知乎、微博、小红书等 | ⚠️ 弱<br/>服务器上跑不了 | ✅ 强<br/>用户本地浏览器 | 🏆 CodeBuddy |
| **读取文章全文**<br/>不只是标题摘要 | ❌ 不支持<br/>只能拿标题+摘要 | ✅ 强<br/>浏览器可渲染全文 | 🏆 CodeBuddy |
| **绕过反爬虫**<br/>Cloudflare 等保护 | ⚠️ 弱<br/>CLI 容易被拦 | ✅ 较强<br/>真实浏览器环境 | 🏆 CodeBuddy |
| **搜索结果数量** | ⚠️ 每词 8 条<br/>兜底 5 条 | ✅ 可翻页<br/>获取更多 | 🏆 CodeBuddy |
| **并行搜索速度** | ✅ 强<br/>5 路并行 | ⚠️ 一般<br/>通常串行 | 🏆 Web APP |
| **AI 智能分析筛选**<br/>三层筛选+评分+洞察 | ✅ 强<br/>完整流水线 | ⚠️ 需自己编排 | 🏆 Web APP |
| **人机协作体验**<br/>用户可以干预和调整 | ✅ 强<br/>5 阶段流水线 | ⚠️ 对话式<br/>交互有限 | 🏆 Web APP |
| **可视化报告** | ✅ 强<br/>Web UI | ⚠️ Markdown | 🏆 Web APP |
| **定时循环研究** | ✅ 内置调度 | ❌ 不支持 | 🏆 Web APP |
| **部署便携性** | ⚠️ 弱<br/>Browser 依赖 | ✅ 强<br/>用户本地 | 🏆 CodeBuddy |

### 🎯 用一句话总结

```
┌──────────────────────────────────┐     ┌──────────────────────────────────┐
│        Web APP 擅长的            │     │      CodeBuddy 擅长的            │
│                                  │     │                                  │
│  🧠 任务编排（拆解研究方向）      │     │  🌐 深度信息获取（全文抓取）      │
│  🎯 AI 分析筛选（三层过滤）      │     │  🔓 登录态平台（知乎、微博等）    │
│  👤 人机协作（用户可介入）        │     │  🛡️ 反爬虫绕过（真实浏览器）     │
│  📊 可视化（漂亮的 UI）          │     │  📄 页面深度读取（评论、全文）    │
│  ⏰ 定时循环（自动追踪）          │     │  🖥️ 本地运行（用户自己的环境）   │
└──────────────────────────────────┘     └──────────────────────────────────┘
                  │                                       │
                  └──────────── 互补配合 ─────────────────┘
```

---

## 4. 解决方案：让 Web APP 和 CodeBuddy 配合工作

### 💡 核心思路

> Web APP 负责 **「想」**（分析、编排、展示），CodeBuddy 负责 **「跑」**（搜索、抓取）。

就像一个公司里：
- **Web APP = 项目经理** — 拆解任务、分配工作、汇总报告
- **CodeBuddy = 外勤人员** — 出去跑腿收集信息、带回来

### 🏗️ 架构设计

```mermaid
sequenceDiagram
    participant U as 👤 用户
    participant W as 🌐 Web APP
    participant AI as 🧠 AI (LLM)
    participant CB as 🤖 CodeBuddy

    U->>W: ① 输入研究课题
    W->>AI: ② AI 拆解搜索维度和关键词
    AI-->>W: 返回搜索方向
    W-->>U: ③ 展示搜索方向，用户确认

    Note over W: ④ 生成结构化搜索任务

    rect rgb(230, 245, 255)
        Note over W,CB: Public 模式平台 → Web APP 自己搜
        W->>W: 搜索 Google News, arXiv, HN...
    end

    rect rgb(255, 243, 224)
        Note over W,CB: Browser 模式平台 → 委托 CodeBuddy
        W->>CB: 发送搜索任务 Prompt
        CB->>CB: 调用浏览器 Skill
        CB->>CB: 打开 Chrome → 搜索知乎/微博/小红书
        CB->>CB: 提取全文 + 评论
        CB-->>W: 返回搜索结果 JSON
    end

    W->>AI: ⑤ AI 筛选 + 分析 + 评分
    AI-->>W: 返回分析结果
    W-->>U: ⑥ 展示搜索结果，用户选择
    U->>W: ⑦ 选择感兴趣的内容
    W->>AI: ⑧ 深入研究 + 生成报告
    AI-->>W: 返回研究报告
    W-->>U: ⑨ 展示完整研究报告
```

### 🔗 通信方式

Web APP 和 CodeBuddy 之间怎么传递信息？有三种方案：

```mermaid
graph TB
    subgraph 方案A["方案 A：本地 HTTP 桥接（推荐）"]
        A1["Web APP<br/>:3001"] -->|"HTTP 请求"| A2["Bridge Server<br/>:3002"]
        A2 -->|"调用"| A3["CodeBuddy<br/>browser-automation Skill"]
        A3 -->|"结果 JSON"| A2
        A2 -->|"HTTP 响应"| A1
    end

    subgraph 方案B["方案 B：MCP 协议（更标准化）"]
        B1["Web APP"] -->|"MCP Tool Call"| B2["CodeBuddy<br/>MCP Server"]
        B2 -->|"MCP Result"| B1
    end

    subgraph 方案C["方案 C：文件系统共享（最简单）"]
        C1["Web APP"] -->|"写入任务 JSON"| C2["共享目录<br/>research/tasks/"]
        C3["CodeBuddy"] -->|"读取任务"| C2
        C3 -->|"写入结果 JSON"| C4["共享目录<br/>research/results/"]
        C1 -->|"读取结果"| C4
    end

    style 方案A fill:#E8F5E9
    style 方案B fill:#E3F2FD
    style 方案C fill:#FFF3E0
```

| 方案 | 复杂度 | 实时性 | 推荐场景 |
|------|:---:|:---:|------|
| **A. HTTP 桥接** | ⭐⭐ 中 | ⚡ 实时 | 正式产品，需要稳定可靠 |
| **B. MCP 协议** | ⭐⭐⭐ 高 | ⚡ 实时 | 长期方案，生态标准化 |
| **C. 文件共享** | ⭐ 低 | 🐢 轮询 | 快速验证原型 |

---

## 5. Web APP 给 CodeBuddy 的搜索 Prompt 长什么样？

当 Web APP 需要 CodeBuddy 帮忙搜索时，它会生成一份 **结构化搜索任务**，就像给外勤人员的工作清单：

```json
{
  "task": "deep_research_search",
  "version": "1.0",

  "context": {
    "topic": "东南亚支付市场现状",
    "role": "product_manager",
    "purpose": "了解竞品格局和市场机会"
  },

  "searches": [
    {
      "dimension": "竞品分析",
      "queries": [
        {
          "keyword": "GrabPay GoPay market share 2026",
          "platforms": ["reddit", "twitter"]
        },
        {
          "keyword": "东南亚移动支付 竞品对比 2026",
          "platforms": ["zhihu", "xiaohongshu"]
        }
      ],
      "instructions": "需要获取文章全文和热门评论，不只是标题摘要"
    },
    {
      "dimension": "用户画像",
      "queries": [
        {
          "keyword": "Southeast Asia mobile payment user behavior",
          "platforms": ["reddit"]
        },
        {
          "keyword": "东南亚 年轻人 支付习惯",
          "platforms": ["zhihu", "weibo"]
        }
      ],
      "instructions": "重点关注用户真实反馈和使用体验分享"
    }
  ],

  "output_format": {
    "type": "search_results",
    "fields": [
      "url",
      "title",
      "content",
      "fullText",
      "comments",
      "platform",
      "date",
      "author",
      "engagement"
    ]
  },

  "constraints": {
    "max_results_per_query": 10,
    "language_preference": ["zh", "en"],
    "time_range": "last_3_months"
  }
}
```

CodeBuddy 收到后，就会：
1. 打开浏览器
2. 按平台逐个搜索
3. 提取全文和评论
4. 把结果打包成标准 JSON 返回

---

## 6. 实施路线图

### 分三步走

```mermaid
gantt
    title 搜索能力增强路线图
    dateFormat  YYYY-MM
    axisFormat  %Y-%m

    section 短期（当前）
    优化 Public 模式搜索质量        :done, s1, 2026-03, 2026-04
    Browser 模式标记为「需本地运行」  :done, s2, 2026-03, 2026-04

    section 中期（1-2 月）
    开发 CodeBuddy 搜索 Skill      :active, m1, 2026-04, 2026-05
    Web APP 新增 CodeBuddy Provider :m2, 2026-04, 2026-05
    本地 HTTP Bridge 通信           :m3, 2026-05, 2026-06

    section 长期（3+ 月）
    MCP 协议标准化                  :l1, 2026-06, 2026-08
    双向实时通信                    :l2, 2026-07, 2026-09
    支持更多搜索执行器（插件化）     :l3, 2026-08, 2026-10
```

### 每步要做什么？

| 阶段 | 做什么 | 效果 |
|------|--------|------|
| **短期** | 保持现有 Public 模式，Browser 模式标注「本地专用」 | 明确能力边界，不让用户困惑 |
| **中期** | 编写 CodeBuddy Skill + 本地 Bridge Server | Web APP 可以委托 CodeBuddy 搜索需要浏览器的平台 |
| **长期** | 接入 MCP 协议，搜索执行器插件化 | 不只是 CodeBuddy，任何支持 MCP 的工具都能成为搜索执行器 |

---

## 7. 常见问题 FAQ

### ❓ CodeBuddy 不在线怎么办？

Web APP 有 **fallback 机制**：如果 CodeBuddy 没有响应，Browser 模式的平台会自动降级到 Google News / Hacker News 搜索，确保研究不会中断。

### ❓ 这样做安全吗？

搜索任务和结果都在 **用户本地** 传输（localhost），不经过外部服务器。CodeBuddy 使用的是用户自己的浏览器和登录态，不需要用户把密码交给 Web APP。

### ❓ 为什么不直接在服务器上装 Chrome？

可以，但有三个问题：
1. **没有登录态** — 服务器的 Chrome 没有你的知乎、微博账号
2. **成本高** — 每个用户都要开一个 Chrome 实例，内存消耗大
3. **容易被封** — 同一个 IP 大量请求，平台会封禁

### ❓ 两者配合后，搜索质量能提升多少？

| 指标 | 仅 Web APP | Web APP + CodeBuddy |
|------|:---:|:---:|
| 可用平台数 | 10 个（+6 个不稳定） | 17 个全部可用 |
| 信息深度 | 标题 + 摘要 | 全文 + 评论 + 讨论 |
| 中文社交平台覆盖 | ❌ 基本不可用 | ✅ 知乎/微博/小红书/B站 |
| 反爬虫成功率 | ~60% | ~95% |
| 每次研究信息量 | ~50-80 条摘要 | ~100-150 条全文 |

---

> 📌 **一句话总结**：Web APP 是聪明的「大脑」，CodeBuddy 是能干的「手脚」。让大脑指挥手脚去收集信息，再由大脑分析整理，这就是最优解。
