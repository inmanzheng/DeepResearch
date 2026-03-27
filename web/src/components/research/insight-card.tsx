import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export interface InsightData {
  source: { title: string; url: string; sourceName: string }
  relevanceScore: number
  soWhat: string
  keyFacts: string[]
  newLeads: string[]
}

interface InsightCardProps {
  insight: InsightData
  /** 深入研究回调 —— 不传则不显示按钮 */
  onDeepDive?: (insight: InsightData) => void
  /** 是否正在创建深入研究 */
  deepDiveLoading?: boolean
}

export function InsightCard({ insight, onDeepDive, deepDiveLoading }: InsightCardProps) {
  const scoreColor = insight.relevanceScore >= 8
    ? "success"
    : insight.relevanceScore >= 5
      ? "warning"
      : "muted"

  return (
    <Card elevation={1} className="transition-all duration-200 hover:shadow-[var(--shadow-elevation-2)]">
      <CardContent className="p-4 flex flex-col gap-3">
        {/* 头部：来源 + 评分 */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <a
              href={insight.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-foreground hover:text-[var(--link)] transition-colors cursor-pointer line-clamp-1"
            >
              {insight.source.title}
            </a>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {insight.source.sourceName}
            </p>
          </div>
          <Badge variant={scoreColor as "success" | "warning" | "muted"} className="shrink-0 text-xs font-semibold">
            {insight.relevanceScore}/10
          </Badge>
        </div>

        {/* So What */}
        <div className="rounded-md bg-[var(--gray-50)] p-3">
          <p className="text-xs font-medium text-muted-foreground mb-1">So What</p>
          <p className="text-sm text-foreground leading-relaxed">{insight.soWhat}</p>
        </div>

        {/* 关键事实 */}
        {insight.keyFacts.length > 0 && (
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-1.5">关键事实</p>
            <ul className="flex flex-col gap-1">
              {insight.keyFacts.map((fact, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                  <span className="w-1 h-1 rounded-full bg-[var(--primary)] mt-2 shrink-0" />
                  <span className="leading-relaxed">{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 深入研究按钮 */}
        {onDeepDive && (
          <div className="flex justify-end pt-1">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs text-[var(--primary)] hover:bg-[var(--primary)]/10"
              onClick={() => onDeepDive(insight)}
              disabled={deepDiveLoading}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
                <path d="M11 8v6M8 11h6" />
              </svg>
              深入研究
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
