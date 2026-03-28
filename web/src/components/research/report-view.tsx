import { MetricCards } from "@/components/research/metric-cards"
import { FindingCard } from "@/components/research/finding-card"
import { InsightCard } from "@/components/research/insight-card"
import type { InsightData } from "@/components/research/insight-card"
import { CompetitorTable } from "@/components/research/competitor-table"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import type { ResearchReport, KeyFinding } from "@/types"

interface ReportViewProps {
  report: ResearchReport
  onDeepDiveFromFinding?: (finding: KeyFinding) => void
  onDeepDiveFromInsight?: (insight: InsightData) => void
  deepDiveLoading?: boolean
}

export function ReportView({
  report,
  onDeepDiveFromFinding,
  onDeepDiveFromInsight,
  deepDiveLoading,
}: ReportViewProps) {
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

      {/* 深度洞察 */}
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
