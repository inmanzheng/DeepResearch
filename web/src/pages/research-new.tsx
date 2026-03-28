import { useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { createResearch, createPromptResearch } from "@/hooks/use-researches"
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label, FieldGroup, Field } from "@/components/ui/label"
import { Search, BookOpen, FileText, BarChart3, Clock, User, Briefcase, TrendingUp, Target, Repeat } from "lucide-react"
import type { ScheduleInterval } from "@/types"

const FLOW_STEPS = [
  { icon: FileText, label: "发布任务", desc: "输入主题和目的" },
  { icon: Search, label: "AI 搜索筛选", desc: "多源搜索并筛选" },
  { icon: BookOpen, label: "选择深入研究", desc: "选择感兴趣的内容" },
  { icon: BarChart3, label: "输出报告方案", desc: "生成研究报告" },
]

const ROLE_PRESETS = [
  {
    key: "product-manager",
    label: "产品经理",
    icon: Target,
    desc: "关注竞品动态和用户体验创新",
    color: "from-blue-500 to-blue-600",
    bgLight: "bg-blue-50 border-blue-200",
    bgActive: "bg-blue-50 border-blue-500 ring-2 ring-blue-200",
  },
  {
    key: "tech-lead",
    label: "技术负责人",
    icon: Briefcase,
    desc: "关注技术架构和可行性评估",
    color: "from-purple-500 to-purple-600",
    bgLight: "bg-purple-50 border-purple-200",
    bgActive: "bg-purple-50 border-purple-500 ring-2 ring-purple-200",
  },
  {
    key: "investor",
    label: "投资分析师",
    icon: TrendingUp,
    desc: "关注市场趋势和商业模式",
    color: "from-emerald-500 to-emerald-600",
    bgLight: "bg-emerald-50 border-emerald-200",
    bgActive: "bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200",
  },
  {
    key: "operator",
    label: "运营经理",
    icon: User,
    desc: "关注增长策略和效率优化",
    color: "from-amber-500 to-amber-600",
    bgLight: "bg-amber-50 border-amber-200",
    bgActive: "bg-amber-50 border-amber-500 ring-2 ring-amber-200",
  },
]

const SCHEDULE_OPTIONS: {
  key: ScheduleInterval | "off"
  label: string
  desc: string
  icon: string
}[] = [
  { key: "off", label: "单次研究", desc: "执行一次研究", icon: "1️⃣" },
  { key: "30m", label: "每 30 分钟", desc: "高频追踪热点变化", icon: "⚡" },
  { key: "1d", label: "每天", desc: "日常信息监控", icon: "📅" },
  { key: "3d", label: "每 3 天", desc: "定期深度跟踪", icon: "📊" },
  { key: "7d", label: "每 7 天", desc: "周度趋势分析", icon: "📈" },
]

export default function ResearchNew() {
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    topic: "",
    purpose: "",
    role: "",
  })
  const [selectedRoleKey, setSelectedRoleKey] = useState<string | null>(null)
  const [customRole, setCustomRole] = useState(false)
  const [scheduleKey, setScheduleKey] = useState<ScheduleInterval | "off">("off")
  const [usePromptMode, setUsePromptMode] = useState(false)

  const canSubmit = formData.topic.trim().length > 0 && !submitting

  const handleRoleSelect = (preset: typeof ROLE_PRESETS[0]) => {
    if (selectedRoleKey === preset.key) {
      setSelectedRoleKey(null)
      setFormData((prev) => ({ ...prev, role: "" }))
    } else {
      setSelectedRoleKey(preset.key)
      setCustomRole(false)
      setFormData((prev) => ({ ...prev, role: preset.label }))
    }
  }

  const handleCustomRole = () => {
    setSelectedRoleKey(null)
    setCustomRole(true)
    setFormData((prev) => ({ ...prev, role: "" }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return

    setSubmitting(true)

    if (usePromptMode) {
      // Prompt 模式：创建 Prompt 模式任务
      createPromptResearch({
        topic: formData.topic.trim(),
        purpose: formData.purpose.trim() || undefined,
        role: formData.role.trim() || undefined,
      })
        .then((data) => {
          navigate(`/research/${data.taskId}`)
        })
        .catch((err) => {
          console.error("Failed to create prompt research:", err)
          setSubmitting(false)
        })
    } else {
      // 传统自闭环模式
      createResearch({
        topic: formData.topic.trim(),
        purpose: formData.purpose.trim() || undefined,
        role: formData.role.trim() || undefined,
        schedule: scheduleKey !== "off"
          ? { enabled: true, interval: scheduleKey }
          : undefined,
      })
        .then((data) => {
          navigate(`/research/${data.taskId}`)
        })
        .catch((err) => {
          console.error("Failed to create research:", err)
          setSubmitting(false)
        })
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-6">
      {/* 面包屑 */}
      <nav className="flex items-center gap-1.5 text-sm mb-6">
        <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
          研究列表
        </Link>
        <svg className="w-3.5 h-3.5 text-muted-foreground/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 18l6-6-6-6" />
        </svg>
        <span className="text-foreground font-medium">新建研究</span>
      </nav>

      {/* 流程预览区 */}
      <div className="mb-6 p-4 rounded-xl bg-gradient-to-r from-gray-50 to-blue-50/30 border border-gray-100">
        <div className="flex items-center justify-between">
          {FLOW_STEPS.map((step, i) => {
            const Icon = step.icon
            return (
              <div key={i} className="flex flex-col items-center flex-1 relative">
                {i > 0 && (
                  <div className="absolute top-4 -left-1/2 w-full h-px bg-gradient-to-r from-gray-200 to-gray-300 -z-0" />
                )}
                <div className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center shadow-sm z-10">
                  <Icon className="w-4 h-4 text-gray-500" />
                </div>
                <span className="mt-1.5 text-[11px] font-medium text-gray-700">{step.label}</span>
                <span className="text-[10px] text-gray-400">{step.desc}</span>
              </div>
            )
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card elevation={2}>
          <CardHeader>
            <CardTitle className="text-lg">新建深度研究</CardTitle>
            <CardDescription>
              AI 将搜索相关信息供你选择后深入研究，最终生成结构化研究报告
            </CardDescription>
          </CardHeader>

          <CardContent>
            <FieldGroup>
              {/* 研究主题 */}
              <Field>
                <Label htmlFor="topic">
                  研究主题 <span className="text-[var(--destructive)]">*</span>
                </Label>
                <Input
                  id="topic"
                  placeholder="例如：线上支付行业发展趋势与微信支付市场份额分析"
                  value={formData.topic}
                  onChange={(e) => setFormData((prev) => ({ ...prev, topic: e.target.value }))}
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">
                  尽可能描述清晰的研究主题，越具体搜索结果越精准
                </p>
              </Field>

              {/* 研究目的 */}
              <Field>
                <Label htmlFor="purpose">研究目的</Label>
                <Textarea
                  id="purpose"
                  placeholder="例如：了解当前线上支付市场竞争格局，为产品战略决策提供数据支撑"
                  value={formData.purpose}
                  onChange={(e) => setFormData((prev) => ({ ...prev, purpose: e.target.value }))}
                  rows={3}
                />
              </Field>

              {/* 研究角色 - 卡片化 */}
              <Field>
                <Label>研究角色</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  选择一个角色视角，AI 将从该角色立场进行分析和筛选
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {ROLE_PRESETS.map((preset) => {
                    const Icon = preset.icon
                    const isActive = selectedRoleKey === preset.key
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => handleRoleSelect(preset)}
                        className={`
                          flex items-start gap-3 p-3 rounded-lg border transition-all duration-200 text-left cursor-pointer
                          ${isActive ? preset.bgActive : `${preset.bgLight} hover:shadow-sm`}
                        `}
                      >
                        <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${preset.color} flex items-center justify-center shrink-0`}>
                          <Icon className="w-4 h-4 text-white" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900">{preset.label}</p>
                          <p className="text-[11px] text-gray-500 leading-relaxed">{preset.desc}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>

                {/* 自定义角色 */}
                <div className="mt-2">
                  {!customRole ? (
                    <button
                      type="button"
                      onClick={handleCustomRole}
                      className="text-xs text-blue-600 hover:text-blue-800 cursor-pointer font-medium"
                    >
                      + 自定义角色
                    </button>
                  ) : (
                    <Input
                      placeholder="输入自定义角色，如：战略分析师"
                      value={formData.role}
                      onChange={(e) => setFormData((prev) => ({ ...prev, role: e.target.value }))}
                      autoFocus
                    />
                  )}
                </div>
              </Field>

              {/* 研究频率 - 定时循环 */}
              <Field>
                <Label className="flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-muted-foreground" />
                  研究频率
                </Label>
                <p className="text-xs text-muted-foreground mb-2">
                  选择循环频率，AI 会定时获取最新信息并与历史数据对比查漏补缺
                </p>
                <div className="flex flex-wrap gap-2">
                  {SCHEDULE_OPTIONS.map((opt) => {
                    const isActive = scheduleKey === opt.key
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setScheduleKey(opt.key)}
                        className={`
                          flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all duration-200 cursor-pointer
                          ${isActive
                            ? "border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-200 font-medium"
                            : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50"
                          }
                        `}
                      >
                        <span className="text-base">{opt.icon}</span>
                        <span>{opt.label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* 选中循环后的说明 */}
                {scheduleKey !== "off" && (
                  <div className="mt-3 p-3 rounded-lg bg-blue-50/60 border border-blue-100">
                    <div className="flex items-start gap-2">
                      <Repeat className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                      <div className="text-xs text-blue-700 leading-relaxed">
                        <p className="font-medium mb-0.5">
                          已启用定时循环 · {SCHEDULE_OPTIONS.find((o) => o.key === scheduleKey)?.label}
                        </p>
                        <p className="text-blue-600/80">
                          首次搜索完成后，AI 将{SCHEDULE_OPTIONS.find((o) => o.key === scheduleKey)?.desc.toLowerCase()}。
                          每次循环会获取最新信息，与历史数据对比，补充新发现并更新评分。
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </Field>

              {/* 执行模式切换 */}
              <Field>
                <Label className="flex items-center gap-2">
                  执行模式
                </Label>
                <p className="text-xs text-muted-foreground mb-2">
                  选择 AI 执行方式：自动模式在服务器端执行；Prompt 模式生成 Prompt 后手动粘贴到 CodeBuddy 执行
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setUsePromptMode(false)}
                    className={`
                      flex-1 flex items-start gap-3 p-3 rounded-lg border transition-all duration-200 text-left cursor-pointer
                      ${!usePromptMode
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                      }
                    `}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">🤖 自动模式</p>
                      <p className="text-[11px] text-gray-500 leading-relaxed">服务器自动执行搜索和分析</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setUsePromptMode(true); setScheduleKey("off") }}
                    className={`
                      flex-1 flex items-start gap-3 p-3 rounded-lg border transition-all duration-200 text-left cursor-pointer
                      ${usePromptMode
                        ? "border-purple-500 bg-purple-50 ring-2 ring-purple-200"
                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                      }
                    `}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">💬 Prompt 模式</p>
                      <p className="text-[11px] text-gray-500 leading-relaxed">生成 Prompt 粘贴到 CodeBuddy 执行</p>
                    </div>
                  </button>
                </div>

                {usePromptMode && (
                  <div className="mt-3 p-3 rounded-lg bg-purple-50/60 border border-purple-100">
                    <div className="text-xs text-purple-700 leading-relaxed">
                      <p className="font-medium mb-0.5">💡 Prompt 模式说明</p>
                      <p className="text-purple-600/80">
                        每个阶段会生成结构化 Prompt，复制到 CodeBuddy 执行后，将返回的 JSON 结果粘贴回来即可继续下一步。
                        适合需要在本地浏览器搜索社交平台（微博、知乎、小红书等）的场景。
                      </p>
                    </div>
                  </div>
                )}
              </Field>
            </FieldGroup>
          </CardContent>

          <CardFooter className="flex items-center justify-between border-t border-border pt-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {scheduleKey !== "off"
                  ? `首次搜索约 2-3 分钟，之后${SCHEDULE_OPTIONS.find((o) => o.key === scheduleKey)?.desc.toLowerCase()}`
                  : "搜索通常需要 2-3 分钟，完成后需要您选择感兴趣的内容"
                }
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/">
                <Button type="button" variant="ghost">
                  取消
                </Button>
              </Link>
              <Button type="submit" loading={submitting} disabled={!canSubmit}>
                {submitting ? "启动中..." : "开始研究"}
              </Button>
            </div>
          </CardFooter>
        </Card>
      </form>

      {/* 提示信息 */}
      <div className="mt-6 flex items-start gap-3 p-4 rounded-lg bg-[var(--info)]/5 border border-[var(--info)]/10">
        <svg className="w-4 h-4 text-[var(--info)] mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
        <div className="text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground mb-1">研究流程说明</p>
          <p>
            提交后 AI 将自动进行多维度搜索和筛选，搜索完成后你可以选择感兴趣的内容进行深入研究，
            最终生成包含执行摘要、关键发现、竞品矩阵和行动建议的完整研究报告。
          </p>
          <p className="mt-1.5">
            <strong>循环研究：</strong>启用后 AI 会按设定周期自动获取最新信息，与历史数据对比查漏补缺，
            确保你始终掌握最新动态。
          </p>
        </div>
      </div>
    </div>
  )
}
