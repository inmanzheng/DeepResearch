import { useState, useCallback } from "react"
import { useParams, Link, useNavigate } from "react-router-dom"
import { useResearchDetail, pauseResearch, resumeResearch, stopResearch, updateConfig } from "@/hooks/use-researches"
import { useSSE } from "@/hooks/use-sse"
import { useDeepDives, createDeepDive } from "@/hooks/use-deep-dive"
import { useProductDesigns, createProductDesign } from "@/hooks/use-product-design"
import { MetricCards } from "@/components/research/metric-cards"
import { ProgressPanel } from "@/components/research/progress-panel"
import { FindingCard } from "@/components/research/finding-card"
import { InsightCard } from "@/components/research/insight-card"
import type { InsightData } from "@/components/research/insight-card"
import { CompetitorTable } from "@/components/research/competitor-table"
import { DeepDiveCard } from "@/components/research/deep-dive-card"
import { ProductDesignCard } from "@/components/research/product-design-card"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label, FieldGroup, Field } from "@/components/ui/label"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import type { ResearchConfig, KeyFinding } from "@/types"

export default function ResearchDetail() {
  const { id } = useParams<{ id: string }>()
  const { detail, loading, error, refetch } = useResearchDetail(id)
  const isActive = detail?.task.status === "running" || detail?.task.status === "paused"
  const { events, connected, latestEvent } = useSSE(id, isActive)
  const { dives, refetch: refetchDives } = useDeepDives(id)
  const { designs } = useProductDesigns(id)
  const navigate = useNavigate()

  const [deepDiveLoading, setDeepDiveLoading] = useState(false)
  const [designLoading, setDesignLoading] = useState(false)

  /** 从关键发现触发深入研究 */
  const handleDeepDiveFromFinding = useCallback(async (finding: KeyFinding) => {
    if (!id) return
    setDeepDiveLoading(true)
    try {
      const { diveId } = await createDeepDive(id, {
        sourceType: "key-finding",
        sourceFinding: {
          title: finding.title,
          content: finding.content,
          sources: finding.sources,
        },
      })
      refetchDives()
      navigate(`/research/${id}/deep-dive/${diveId}`)
    } catch (err) {
      console.error("创建深入研究失败:", err)
    } finally {
      setDeepDiveLoading(false)
    }
  }, [id, navigate, refetchDives])

  /** 从洞察卡片触发深入研究 */
  const handleDeepDiveFromInsight = useCallback(async (insight: InsightData) => {
    if (!id) return
    setDeepDiveLoading(true)
    try {
      const { diveId } = await createDeepDive(id, {
        sourceType: "insight",
        sourceFinding: {
          title: insight.source.title,
          content: insight.soWhat,
          sources: [insight.source.url],
          relevanceScore: insight.relevanceScore,
        },
      })
      refetchDives()
      navigate(`/research/${id}/deep-dive/${diveId}`)
    } catch (err) {
      console.error("创建深入研究失败:", err)
    } finally {
      setDeepDiveLoading(false)
    }
  }, [id, navigate, refetchDives])

  /** 从研究报告直接生成产品方案 */
  const handleCreateDesign = useCallback(async () => {
    if (!id) return
    setDesignLoading(true)
    try {
      const { designId } = await createProductDesign(id, {
        sourceType: "research",
        sourceId: id,
      })
      navigate(`/research/${id}/product-design/${designId}`)
    } catch (err) {
      console.error("创建产品方案失败:", err)
    } finally {
      setDesignLoading(false)
    }
  }, [id, navigate])

  // 加载状态
  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-3">
          <svg className="w-8 h-8 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-sm text-muted-foreground">加载研究详情...</span>
        </div>
      </div>
    )
  }

  // 错误状态
  if (error || !detail) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-4">
        <div className="w-12 h-12 rounded-full bg-[var(--destructive)]/10 flex items-center justify-center">
          <svg className="w-6 h-6 text-[var(--destructive)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
        </div>
        <p className="text-sm text-muted-foreground">{error || "研究课题不存在"}</p>
        <Link to="/">
          <Button variant="outline" size="sm">返回列表</Button>
        </Link>
      </div>
    )
  }

  const { task, report } = detail

  return (
    <div className="max-w-5xl mx-auto px-6 py-6">
      {/* 面包屑 */}
      <nav className="flex items-center gap-1.5 text-sm mb-5">
        <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
          研究列表
        </Link>
        <svg className="w-3.5 h-3.5 text-muted-foreground/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 18l6-6-6-6" />
        </svg>
        <span className="text-foreground font-medium line-clamp-1">{task.topic}</span>
      </nav>

      {/* 页面标题 */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground leading-snug">{task.topic}</h1>
          {task.purpose && (
            <p className="text-sm text-muted-foreground mt-1.5">{task.purpose}</p>
          )}
        </div>
        <StatusBadge status={task.status} cycleCount={task.cycleCount} />
      </div>

      {/* 进行中/暂停状态：控制面板 + 进度面板 */}
      {isActive && id && (
        <div className="flex flex-col gap-4 mb-6">
          <ControlPanel
            taskId={id}
            status={task.status}
            config={task.config}
            onStatusChange={refetch}
          />
          <ProgressPanel events={events} latestEvent={latestEvent} connected={connected} />
        </div>
      )}

      {/* 已完成/已停止状态：报告展示 */}
      {report && (
        <ReportView
          report={report}
          onDeepDiveFromFinding={handleDeepDiveFromFinding}
          onDeepDiveFromInsight={handleDeepDiveFromInsight}
          deepDiveLoading={deepDiveLoading}
        />
      )}

      {/* 深入研究列表 */}
      {dives.length > 0 && (
        <section className="mt-6">
          <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
              <path d="M11 8v6M8 11h6" />
            </svg>
            深入研究
            <Badge variant="muted" className="text-[11px] font-normal">{dives.length}</Badge>
          </h2>
          <div className="flex flex-col gap-3">
            {dives.map((dive) => (
              <DeepDiveCard key={dive.id} dive={dive} researchId={id!} />
            ))}
          </div>
        </section>
      )}

      {/* 产品方案列表 */}
      {designs.length > 0 && (
        <section className="mt-6">
          <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
              <line x1="9" y1="21" x2="9" y2="9" />
            </svg>
            产品方案
            <Badge variant="muted" className="text-[11px] font-normal">{designs.length}</Badge>
          </h2>
          <div className="flex flex-col gap-3">
            {designs.map((design) => (
              <ProductDesignCard key={design.id} design={design} researchId={id!} />
            ))}
          </div>
        </section>
      )}

      {/* 底部操作：探索产品方案（仅在有报告时显示） */}
      {report && (task.status === "completed" || task.status === "stopped") && (
        <div className="mt-8 flex justify-center">
          <Button
            size="lg"
            variant="outline"
            onClick={handleCreateDesign}
            loading={designLoading}
            className="gap-2"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
              <line x1="9" y1="21" x2="9" y2="9" />
            </svg>
            从研究报告探索产品方案
          </Button>
        </div>
      )}

      {/* 失败状态 */}
      {task.status === "failed" && !report && (
        <Card elevation={1} className="border-[var(--destructive)]/20">
          <CardContent className="p-6 flex flex-col items-center gap-3">
            <svg className="w-10 h-10 text-[var(--destructive)]/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="10" />
              <path d="M15 9l-6 6M9 9l6 6" />
            </svg>
            <p className="text-sm text-muted-foreground">研究过程中发生错误，请稍后重试</p>
          </CardContent>
        </Card>
      )}

      {/* 停止状态 */}
      {task.status === "stopped" && !report && (
        <Card elevation={1} className="border-[var(--warning)]/20">
          <CardContent className="p-6 flex flex-col items-center gap-3">
            <svg className="w-10 h-10 text-[var(--warning)]/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="6" y="6" width="12" height="12" rx="1" />
            </svg>
            <p className="text-sm text-muted-foreground">研究已手动停止</p>
            {task.cycleCount != null && task.cycleCount > 0 && (
              <p className="text-xs text-muted-foreground">已完成 {task.cycleCount} 轮循环研究</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function StatusBadge({ status, cycleCount }: { status: string; cycleCount?: number }) {
  const cycleSuffix = cycleCount != null && cycleCount > 0 ? ` · 第${cycleCount}轮` : ""
  switch (status) {
    case "running":
      return <Badge variant="info" className="shrink-0">进行中{cycleSuffix}</Badge>
    case "paused":
      return <Badge variant="warning" className="shrink-0">已暂停{cycleSuffix}</Badge>
    case "completed":
      return <Badge variant="success" className="shrink-0">已完成</Badge>
    case "stopped":
      return <Badge variant="secondary" className="shrink-0">已停止{cycleSuffix}</Badge>
    case "failed":
      return <Badge variant="destructive" className="shrink-0">失败</Badge>
    default:
      return null
  }
}

/**
 * 研究控制面板 — 暂停/恢复/停止/调整参数
 */
function ControlPanel({
  taskId,
  status,
  config,
  onStatusChange,
}: {
  taskId: string
  status: string
  config?: ResearchConfig
  onStatusChange: () => void
}) {
  const [operating, setOperating] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [editConfig, setEditConfig] = useState({
    maxRounds: String(config?.maxRounds ?? 2),
    maxQueriesPerRound: String(config?.maxQueriesPerRound ?? 20),
    cycleIntervalSeconds: String(config?.cycleIntervalSeconds ?? 0),
    purpose: config?.purpose ?? "",
    role: config?.role ?? "",
  })
  const [configSaving, setConfigSaving] = useState(false)

  const handlePause = useCallback(async () => {
    setOperating(true)
    try {
      await pauseResearch(taskId)
      onStatusChange()
    } catch (err) {
      console.error("暂停失败:", err)
    } finally {
      setOperating(false)
    }
  }, [taskId, onStatusChange])

  const handleResume = useCallback(async () => {
    setOperating(true)
    try {
      await resumeResearch(taskId)
      onStatusChange()
    } catch (err) {
      console.error("恢复失败:", err)
    } finally {
      setOperating(false)
    }
  }, [taskId, onStatusChange])

  const handleStop = useCallback(async () => {
    setOperating(true)
    try {
      await stopResearch(taskId)
      onStatusChange()
    } catch (err) {
      console.error("停止失败:", err)
    } finally {
      setOperating(false)
    }
  }, [taskId, onStatusChange])

  const handleSaveConfig = useCallback(async () => {
    setConfigSaving(true)
    try {
      await updateConfig(taskId, {
        maxRounds: parseInt(editConfig.maxRounds),
        maxQueriesPerRound: parseInt(editConfig.maxQueriesPerRound),
        cycleIntervalSeconds: parseInt(editConfig.cycleIntervalSeconds),
        purpose: editConfig.purpose || undefined,
        role: editConfig.role || undefined,
      })
      setShowConfig(false)
      onStatusChange()
    } catch (err) {
      console.error("更新配置失败:", err)
    } finally {
      setConfigSaving(false)
    }
  }, [taskId, editConfig, onStatusChange])

  return (
    <Card elevation={1}>
      <CardContent className="p-4">
        {/* 控制按钮 */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {status === "running" && (
              <Button
                variant="outline"
                size="sm"
                onClick={handlePause}
                disabled={operating}
                className="gap-1.5"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
                暂停
              </Button>
            )}
            {status === "paused" && (
              <Button
                size="sm"
                onClick={handleResume}
                disabled={operating}
                className="gap-1.5"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="5,3 19,12 5,21" />
                </svg>
                继续研究
              </Button>
            )}
            <Button
              variant="destructive"
              size="sm"
              onClick={handleStop}
              disabled={operating}
              className="gap-1.5"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="6" y="6" width="12" height="12" rx="1" />
              </svg>
              停止
            </Button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowConfig(!showConfig)}
            className="gap-1.5 text-muted-foreground"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            调整参数
          </Button>
        </div>

        {/* 当前配置摘要 */}
        {config && !showConfig && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge variant="muted" className="text-[11px] font-normal">
              每轮 {config.maxRounds} 轮搜索
            </Badge>
            <Badge variant="muted" className="text-[11px] font-normal">
              每轮 {config.maxQueriesPerRound} 条查询
            </Badge>
            {config.cycleIntervalSeconds > 0 && (
              <Badge variant="muted" className="text-[11px] font-normal">
                循环间隔 {formatInterval(config.cycleIntervalSeconds)}
              </Badge>
            )}
            {config.role && (
              <Badge variant="muted" className="text-[11px] font-normal">
                角色：{config.role}
              </Badge>
            )}
          </div>
        )}

        {/* 参数调整表单 */}
        {showConfig && (
          <div className="mt-4 p-4 rounded-lg bg-[var(--gray-50)] border border-[var(--gray-alpha-200)]">
            <h4 className="text-sm font-medium text-foreground mb-3 flex items-center gap-1.5">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9" />
              </svg>
              调整研究参数
            </h4>
            <p className="text-xs text-muted-foreground mb-4">
              修改参数将在下一轮搜索循环中生效。建议先暂停再调整。
            </p>
            <FieldGroup>
              <div className="grid grid-cols-3 gap-3">
                <Field>
                  <Label className="text-xs">搜索轮数</Label>
                  <Select
                    value={editConfig.maxRounds}
                    onValueChange={(v) => setEditConfig((prev) => ({ ...prev, maxRounds: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 轮</SelectItem>
                      <SelectItem value="2">2 轮</SelectItem>
                      <SelectItem value="3">3 轮</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <Label className="text-xs">每轮查询数</Label>
                  <Select
                    value={editConfig.maxQueriesPerRound}
                    onValueChange={(v) => setEditConfig((prev) => ({ ...prev, maxQueriesPerRound: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10 条</SelectItem>
                      <SelectItem value="15">15 条</SelectItem>
                      <SelectItem value="20">20 条</SelectItem>
                      <SelectItem value="30">30 条</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <Label className="text-xs">循环间隔</Label>
                  <Select
                    value={editConfig.cycleIntervalSeconds}
                    onValueChange={(v) => setEditConfig((prev) => ({ ...prev, cycleIntervalSeconds: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">不循环</SelectItem>
                      <SelectItem value="300">5 分钟</SelectItem>
                      <SelectItem value="600">10 分钟</SelectItem>
                      <SelectItem value="1800">30 分钟</SelectItem>
                      <SelectItem value="3600">1 小时</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <Label className="text-xs">研究目的</Label>
                  <Input
                    value={editConfig.purpose}
                    onChange={(e) => setEditConfig((prev) => ({ ...prev, purpose: e.target.value }))}
                    placeholder="研究目的（可选）"
                  />
                </Field>
                <Field>
                  <Label className="text-xs">研究角色</Label>
                  <Input
                    value={editConfig.role}
                    onChange={(e) => setEditConfig((prev) => ({ ...prev, role: e.target.value }))}
                    placeholder="角色/立场（可选）"
                  />
                </Field>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowConfig(false)}
                >
                  取消
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveConfig}
                  loading={configSaving}
                >
                  应用修改
                </Button>
              </div>
            </FieldGroup>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function formatInterval(seconds: number): string {
  if (seconds < 60) return `${seconds}秒`
  if (seconds < 3600) return `${Math.round(seconds / 60)}分钟`
  return `${Math.round(seconds / 3600)}小时`
}

function ReportView({
  report,
  onDeepDiveFromFinding,
  onDeepDiveFromInsight,
  deepDiveLoading,
}: {
  report: NonNullable<import("@/types").ResearchDetail["report"]>
  onDeepDiveFromFinding?: (finding: KeyFinding) => void
  onDeepDiveFromInsight?: (insight: InsightData) => void
  deepDiveLoading?: boolean
}) {
  // 计算筛选统计
  const filterStats = report.rounds?.reduce(
    (acc, r) => {
      if (r.filterStats) {
        acc.totalInput += r.filterStats.totalInput
        acc.accepted += r.filterStats.acceptedCount
        acc.rejected += r.filterStats.rejectedCount
      }
      return acc
    },
    { totalInput: 0, accepted: 0, rejected: 0 }
  ) ?? { totalInput: 0, accepted: 0, rejected: 0 }

  const hasFilter = filterStats.totalInput > 0

  return (
    <div className="flex flex-col gap-6">
      {/* 指标卡 */}
      <MetricCards
        metrics={[
          {
            label: "搜索轮数",
            value: report.rounds?.length ?? 0,
            icon: (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0118.8-4.3M22 12.5a10 10 0 01-18.8 4.3" />
              </svg>
            ),
          },
          {
            label: "搜索结果",
            value: `${report.totalSearches}`,
            icon: (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
            ),
          },
          {
            label: hasFilter ? "筛选通过" : "有效来源",
            value: hasFilter ? `${filterStats.accepted}/${filterStats.totalInput}` : report.totalSources,
            icon: (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {hasFilter ? (
                  <polygon points="22,3 2,3 10,12.46 10,19 14,21 14,12.46" />
                ) : (
                  <path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                )}
              </svg>
            ),
          },
          {
            label: "关键洞察",
            value: report.keyFindings.length,
            icon: (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
            ),
          },
        ]}
      />

      {/* 执行摘要 */}
      {report.executiveSummary && (
        <Card elevation={1}>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14,2 14,8 20,8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              执行摘要
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">{report.executiveSummary}</p>
          </CardContent>
        </Card>
      )}

      {/* 关键发现 */}
      {report.keyFindings.length > 0 && (
        <section>
          <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
            </svg>
            关键发现
          </h2>
          <div className="flex flex-col gap-3">
            {report.keyFindings.map((finding, i) => (
              <FindingCard
                key={i}
                finding={finding}
                index={i}
                onDeepDive={onDeepDiveFromFinding}
                deepDiveLoading={deepDiveLoading}
              />
            ))}
          </div>
        </section>
      )}

      {/* 深度洞察（SELECTIVE EXPANSION：展示高质量 Insight 卡片） */}
      {(() => {
        const allInsights = report.rounds
          ?.flatMap((r) => r.insights)
          .filter((insight) => insight.relevanceScore >= 7)
          .sort((a, b) => b.relevanceScore - a.relevanceScore)
        if (!allInsights || allInsights.length === 0) return null
        return (
          <section>
            <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
              深度洞察
              <Badge variant="muted" className="text-[11px] font-normal">{allInsights.length}</Badge>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {allInsights.slice(0, 12).map((insight, i) => (
                <InsightCard
                  key={i}
                  insight={insight}
                  onDeepDive={onDeepDiveFromInsight}
                  deepDiveLoading={deepDiveLoading}
                />
              ))}
            </div>
          </section>
        )
      })()}

      {/* 竞品矩阵 */}
      {report.competitorMatrix && report.competitorMatrix.length > 0 && (
        <CompetitorTable competitors={report.competitorMatrix} />
      )}

      {/* 趋势分析 */}
      {report.trends.length > 0 && (
        <Card elevation={1}>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="22,12 18,12 15,21 9,3 6,12 2,12" />
              </svg>
              趋势分析
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-2.5">
              {report.trends.map((trend, i) => (
                <li key={i} className="flex items-start gap-3 text-sm">
                  <span className="text-muted-foreground font-mono text-xs mt-0.5 shrink-0 w-5 text-right">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-foreground leading-relaxed">{trend}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      {/* 风险与机会 */}
      {(report.risksAndOpportunities.risks.length > 0 || report.risksAndOpportunities.opportunities.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 风险 */}
          <Card elevation={1}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <svg className="w-4 h-4 text-[var(--destructive)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span className="text-[var(--destructive)]">风险</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2">
                {report.risksAndOpportunities.risks.map((risk, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <svg className="w-3.5 h-3.5 text-[var(--destructive)] mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M15 9l-6 6M9 9l6 6" />
                    </svg>
                    <span className="text-foreground leading-relaxed">{risk}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* 机会 */}
          <Card elevation={1}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <svg className="w-4 h-4 text-[var(--success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="16,12 12,8 8,12" />
                  <line x1="12" y1="16" x2="12" y2="8" />
                </svg>
                <span className="text-[var(--success)]">机会</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2">
                {report.risksAndOpportunities.opportunities.map((opp, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <svg className="w-3.5 h-3.5 text-[var(--success)] mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="16,12 12,8 8,12" />
                    </svg>
                    <span className="text-foreground leading-relaxed">{opp}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 行动建议 */}
      {report.actionItems.length > 0 && (
        <Card elevation={1}>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="9,11 12,14 22,4" />
                <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
              </svg>
              行动建议
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-3">
              {report.actionItems.map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] text-[11px] font-semibold shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="text-sm text-foreground leading-relaxed">{item}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
