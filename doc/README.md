# 📚 DeepResearch 项目文档

> 本目录包含 DeepResearch 项目的技术文档，系统性地记录了架构设计、开发决策、API 参考和部署指南。

## 文档索引

| 文档 | 说明 | 关键内容 |
|------|------|----------|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 整体架构设计 | 系统架构图、管道数据流、模块职责划分、类型系统概览 |
| [PROBLEMS-AND-SOLUTIONS.md](./PROBLEMS-AND-SOLUTIONS.md) | 问题与解决方案 | 5 个核心问题的背景、影响、方案和效果，按开发时间线组织 |
| [MODULE-DESIGN.md](./MODULE-DESIGN.md) | 模块设计决策 | 8 个核心模块的设计、接口契约、关键实现细节、设计权衡 |
| [API-REFERENCE.md](./API-REFERENCE.md) | API 完整参考 | 21 个 REST 端点、CLI 参数、8 个环境变量、16 种 SSE 事件 |
| [SOURCE-STRATEGY.md](./SOURCE-STRATEGY.md) | 信息源体系 | 16 个源的元数据、4 种角色策略映射、源选择算法 |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | 部署与运行指南 | 环境配置、依赖安装、开发/生产运行、常见问题排查 |
| [../CHANGELOG.md](../CHANGELOG.md) | 变更日志 | 2026-03-27 当天 v0.1.0 到 v0.4.0 的完整变更记录 |

## 项目概览

**DeepResearch** 是一个 AI 深度研究引擎，在 2026-03-27 一天内从零构建完成。核心能力：

- **管道式架构**：Source Strategy → Decomposer → Searcher → Filterer → Analyzer → Reporter
- **多源并行搜索**：16 个信息源（Product Hunt、TechCrunch、36Kr、GitHub、HackerNews 等）
- **角色视角筛选**：4 种预设角色策略（产品经理、CTO、投资分析师、运营）
- **持续循环研究**：支持暂停/恢复/参数热更新
- **全栈 Web UI**：Bun + Hono 后端 + React + Vite 前端
- **扩展管道**：Deep Dive（二次聚焦研究）→ Product Design（产品方案生成）→ Prototype（HTML 原型生成）

## 技术栈

| 层 | 技术 |
|----|------|
| 运行时 | Bun (TypeScript) |
| 搜索引擎 | opencli-rs (Rust CLI, 55+ 站点) |
| LLM | OpenAI / Anthropic / 兼容接口 |
| Web 后端 | Hono |
| Web 前端 | React 18 + Vite + Tailwind + shadcn/ui |
| 输出 | Markdown + JSON |

## 如何阅读

- **新接手项目** → 先读 [ARCHITECTURE.md](./ARCHITECTURE.md)，再看 [MODULE-DESIGN.md](./MODULE-DESIGN.md)
- **了解设计决策** → 读 [PROBLEMS-AND-SOLUTIONS.md](./PROBLEMS-AND-SOLUTIONS.md) 了解迭代演进
- **接入 API** → 直接看 [API-REFERENCE.md](./API-REFERENCE.md)
- **理解信息源** → 看 [SOURCE-STRATEGY.md](./SOURCE-STRATEGY.md)
- **部署运行** → 看 [DEPLOYMENT.md](./DEPLOYMENT.md)
