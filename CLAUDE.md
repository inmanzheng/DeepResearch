# DeepResearch

## gstack

Use /browse from gstack for all web browsing. Never use mcp__claude-in-chrome__* tools.

Available skills: /office-hours, /plan-ceo-review, /plan-eng-review, /plan-design-review,
/design-consultation, /review, /ship, /land-and-deploy, /canary, /benchmark, /browse,
/qa, /qa-only, /design-review, /setup-browser-cookies, /setup-deploy, /retro,
/investigate, /document-release, /codex, /cso, /autoplan, /careful, /freeze, /guard,
/unfreeze, /gstack-upgrade.

## ad-ui-design-system

微信广告流量主设计系统（AD UI）完整知识包。包含 42 个组件的正确用法、
Design Token 规则、图标选择、间距排版规范，以及质量审查和精修工作流。
当使用 AD UI 组件库、@aspect-ad-ui/icons 图标包、或开发微信广告后台、
流量主后台、AMS 广告管理系统的 UI 时自动触发。

Skill 路径: .claude/skills/ad-ui-skill/SKILL.md

### 关键规则
- 组件从 `@/components/ui/[组件名]` 导入
- 图标从 `@aspect-ad-ui/icons` 导入，不用 lucide-react
- 颜色用语义 Token（`text-primary`、`bg-destructive`），不用 Tailwind 色板
- 间距用 `gap-*`，不用 `space-y-*`
- 表单用 FieldGroup + Field 包裹
- Dialog/Drawer 必须有 Title
- 安装组件后必须替换 lucide-react 图标为 AD UI 图标

### 规则文件
- rules/design-guidelines.md — 设计准则总纲
- rules/design-tokens.md — 色彩与 Design Token
- rules/forms.md — 表单与输入
- rules/actions.md — 操作与触发（Button）
- rules/overlays.md — 浮层与弹窗
- rules/data-display.md — 数据展示
- rules/navigation.md — 导航
- rules/motion.md — 动效与交互
- rules/icons.md — 图标规范

### 参考文件
- references/page-patterns/ — 页面模式（仪表盘/列表页/配置页/财务页/分析页）
- references/component-recipes/ — 组件配方（指标卡/筛选栏/状态Tab/创建表单/表格/布局）
- references/business-context.md — 流量主业务术语
- references/sitemap.md — 全站导航结构
- references/chart-tokens.md — 图表颜色 Token

### 质量工作流
- workflows/audit.md — 质量审查（"审查"、"检查质量"、"review"）
- workflows/polish.md — 精修（"精修"、"polish"、"发布前检查"）
