import { useState, useCallback } from "react"
import { useParams, Link, useNavigate } from "react-router-dom"
import { useDeepDiveDetail } from "@/hooks/use-deep-dive"
import { useSSE } from "@/hooks/use-sse"
import { createProductDesign } from "@/hooks/use-product-design"
import { MetricCards } from "@/components/research/metric-cards"
import { ProgressPanel } from "@/components/research/progress-panel"
import { FindingCard } from "@/components/research/finding-card"
import { CompetitorTable } from "@/components/research/competitor-table"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export default function DeepDiveDetail() {
  const { id: researchId, diveId } = useParams<{ id: string; diveId: string }>()
  const { detail, loading, error, refetch } = useDeepDiveDetail(researchId, diveId)
  const isActive = detail?.task.status === "running"
  const { events, connected, latestEvent } = useSSE(
    isActive && researchId && diveId ? `${researchId}/deep-dives/${diveId}` : undefined,
    isActive
  )

  const navigate = useNavigate()
  const [designLoading, setDesignLoading] = useState(false)

  const handleCreateDesign = useCallback(async () => {
    if (!researchId || !diveId) return
    setDesignLoading(true)
    try {
      const { designId } = await createProductDesign(researchId, {
        sourceType: "deep-dive",
        sourceId: diveId,
      })
      navigate(`/research/${researchId}/product-design/${designId}`)
    } catch (err) {
      console.error("创建产品方案失败:", err)
    } finally {
      setDesignLoading(false)
    }
  }, [researchId, diveId, navigate])

  // 加载状态
  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-3">
          <svg className="w-8 h-8 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-sm text-muted-foreground">加载深入研究...</span>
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
        <p className="text-sm text-muted-foreground">{error || "深入研究不存在"}</p>
        <Link to={`/research/${researchId}`}>
          <Button variant="outline" size="sm">返回研究详情</Button>
        </Link>
      </div>
    )
  }

  const { task, report } = detail

  return (
    <div className="max-w-5xl mx-auto px-6 py-6">
      {/* 面包屑 */}
      <nav className="flex items-center gap-1.5 text-sm mb-5 flex-wrap">
        <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
          研究列表
        </Link>
        <ChevronRight />
        <Link to={`/research/${researchId}`} className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
          研究详情
        </Link>
        <ChevronRight />
        <span className="text-foreground font-medium line-clamp-1">深入研究</span>
      </nav>

      {/* 页面标题 */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="muted" className="text-[11px] font-normal">
              {task.sourceType === "key-finding" ? "关键发现" : "深度洞察"}
            </Badge>
          </div>
          <h1 className="text-xl font-semibold text-foreground leading-snug">{task.topic}</h1>
        </div>
        <StatusBadge status={task.status} />
      </div>

      {/* 原始触发内容 */}
      <Card elevation={1} className="mb-6">
        <CardContent className="p-4">
          <p className="text-xs font-medium text-muted-foreground mb-1">触发源</p>
          <p className="text-sm font-medium text-foreground">{task.sourceFinding.title}</p>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{task.sourceFinding.content}</p>
        </CardContent>
      </Card>

      {/* 进行中状态：进度面板 */}
      {isActive && (
        <div className="mb-6">
          <ProgressPanel events={events} latestEvent={latestEvent} connected={connected} />
        </div>
      )}

      {/* 已完成：报告展示 */}
      {report && <DeepDiveReportView report={report} />}

      {/* 失败状态 */}
      {task.status === "failed" && !report && (
        <Card elevation={1} className="border-[var(--destructive)]/20">
          <CardContent className="p-6 flex flex-col items-center gap-3">
            <svg className="w-10 h-10 text-[var(--destructive)]/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="10" />
              <path d="M15 9l-6 6M9 9l6 6" />
            </svg>
            <p className="text-sm text-muted-foreground">深入研究过程中发生错误</p>
          </CardContent>
        </Card>
      )}

      {/* 底部操作：探索产品方案 */}
      {task.status === "completed" && report && (
        <div className="mt-8 flex justify-center">
          <Button
            size="lg"
            onClick={handleCreateDesign}
            loading={designLoading}
            className="gap-2"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3v18M3 12h18" />
            </svg>
            探索产品方案
          </Button>
        </div>
      )}
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "running":
      return <Badge variant="info" className="shrink-0">研究中</Badge>
    case "completed":
      return <Badge variant="success" className="shrink-0">已完成</Badge>
    case "failed":
      return <Badge variant="destructive" className="shrink-0">失败</Badge>
    default:
      return null
  }
}

function ChevronRight() {
  return (
    <svg className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}

/** 深入研究报告展示（精简版 ReportView） */
function DeepDiveReportView({ report }: { report: NonNullable<import("@/types").DeepDiveDetail["report"]> }) {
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
            value: report.totalSearches,
            icon: (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
            ),
          },
          {
            label: "有效来源",
            value: report.totalSources,
            icon: (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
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
              研究摘要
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
              <FindingCard key={i} finding={finding} index={i} />
            ))}
          </div>
        </section>
      )}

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
