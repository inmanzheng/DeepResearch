import { useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { createResearch } from "@/hooks/use-researches"
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label, FieldGroup, Field } from "@/components/ui/label"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"

export default function ResearchNew() {
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    topic: "",
    purpose: "",
    role: "",
    maxRounds: "2",
    maxQueriesPerRound: "20",
    cycleIntervalSeconds: "0",
  })

  const canSubmit = formData.topic.trim().length > 0 && !submitting

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return

    setSubmitting(true)
    createResearch({
      topic: formData.topic.trim(),
      purpose: formData.purpose.trim() || undefined,
      role: formData.role.trim() || undefined,
      maxRounds: parseInt(formData.maxRounds),
      maxQueriesPerRound: parseInt(formData.maxQueriesPerRound),
      cycleIntervalSeconds: parseInt(formData.cycleIntervalSeconds),
    })
      .then((data) => {
        navigate(`/research/${data.taskId}`)
      })
      .catch((err) => {
        console.error("Failed to create research:", err)
        setSubmitting(false)
      })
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

      <form onSubmit={handleSubmit}>
        <Card elevation={2}>
          <CardHeader>
            <CardTitle className="text-lg">新建深度研究</CardTitle>
            <CardDescription>
              填写研究参数，AI 将自动进行多维度搜索、分析并生成研究报告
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

              {/* 研究角色 */}
              <Field>
                <Label htmlFor="role">研究角色</Label>
                <Input
                  id="role"
                  placeholder="例如：产品经理、战略分析师、投资研究员"
                  value={formData.role}
                  onChange={(e) => setFormData((prev) => ({ ...prev, role: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">
                  指定角色可帮助 AI 从特定视角进行分析
                </p>
              </Field>

              {/* 搜索参数 */}
              <div className="grid grid-cols-2 gap-4">
                <Field>
                  <Label htmlFor="maxRounds">搜索轮数</Label>
                  <Select
                    value={formData.maxRounds}
                    onValueChange={(v) => setFormData((prev) => ({ ...prev, maxRounds: v }))}
                  >
                    <SelectTrigger id="maxRounds">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 轮</SelectItem>
                      <SelectItem value="2">2 轮（推荐）</SelectItem>
                      <SelectItem value="3">3 轮</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    更多轮次可挖掘更深层信息
                  </p>
                </Field>

                <Field>
                  <Label htmlFor="maxQueries">每轮查询数</Label>
                  <Select
                    value={formData.maxQueriesPerRound}
                    onValueChange={(v) => setFormData((prev) => ({ ...prev, maxQueriesPerRound: v }))}
                  >
                    <SelectTrigger id="maxQueries">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10 条</SelectItem>
                      <SelectItem value="15">15 条</SelectItem>
                      <SelectItem value="20">20 条（推荐）</SelectItem>
                      <SelectItem value="30">30 条</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    更多查询可覆盖更广维度
                  </p>
                </Field>
              </div>

              {/* 循环模式 */}
              <Field>
                <Label htmlFor="cycleInterval">研究模式</Label>
                <Select
                  value={formData.cycleIntervalSeconds}
                  onValueChange={(v) => setFormData((prev) => ({ ...prev, cycleIntervalSeconds: v }))}
                >
                  <SelectTrigger id="cycleInterval">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">单次研究</SelectItem>
                    <SelectItem value="300">持续循环（每 5 分钟）</SelectItem>
                    <SelectItem value="600">持续循环（每 10 分钟）</SelectItem>
                    <SelectItem value="1800">持续循环（每 30 分钟）</SelectItem>
                    <SelectItem value="3600">持续循环（每 1 小时）</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {parseInt(formData.cycleIntervalSeconds) > 0
                    ? "持续循环模式：完成一轮后间隔指定时间再次搜索，可中途调整参数。支持暂停/恢复/停止"
                    : "单次模式：执行一轮搜索分析后结束"
                  }
                </p>
              </Field>
            </FieldGroup>
          </CardContent>

          <CardFooter className="flex justify-end gap-3 border-t border-border pt-4">
            <Link to="/">
              <Button type="button" variant="ghost">
                取消
              </Button>
            </Link>
            <Button type="submit" loading={submitting} disabled={!canSubmit}>
              {submitting ? "启动中..." : "开始研究"}
            </Button>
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
          <p className="font-medium text-foreground mb-1">研究过程说明</p>
          <p>
            研究启动后，AI 将自动执行多轮搜索和分析。每轮包含：维度拆解 → 多源并行搜索 → 角色视角筛选 → 洞察提取。
            {parseInt(formData.cycleIntervalSeconds) > 0
              ? "在持续循环模式下，每轮完成后会等待指定时间再进行下一轮，您可以随时暂停、调整参数后继续。"
              : "整个过程通常需要 2-5 分钟，您可以在详情页实时查看进度。"
            }
          </p>
        </div>
      </div>
    </div>
  )
}
