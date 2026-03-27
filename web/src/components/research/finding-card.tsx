import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import type { KeyFinding } from "@/types"

interface FindingCardProps {
  finding: KeyFinding
  index: number
  /** 深入研究回调 —— 不传则不显示按钮 */
  onDeepDive?: (finding: KeyFinding) => void
  /** 是否正在创建深入研究 */
  deepDiveLoading?: boolean
}

export function FindingCard({ finding, index, onDeepDive, deepDiveLoading }: FindingCardProps) {
  return (
    <Card elevation={1} className="transition-all duration-200 hover:shadow-[var(--shadow-elevation-2)]">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] text-xs font-semibold shrink-0 mt-0.5">
              {index + 1}
            </span>
            <CardTitle className="text-sm leading-relaxed">
              {finding.title}
            </CardTitle>
          </div>
          <ImportanceStars level={finding.importance} />
        </div>
      </CardHeader>
      <CardContent className="pl-[52px]">
        <p className="text-sm text-muted-foreground leading-relaxed">
          {finding.content}
        </p>
        <div className="flex items-center justify-between mt-3">
          {finding.sources.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {finding.sources.map((source, i) => (
                <a
                  key={i}
                  href={source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-[var(--link)] hover:underline underline-offset-2 cursor-pointer truncate max-w-[200px]"
                >
                  {formatSourceUrl(source)}
                </a>
              ))}
            </div>
          ) : <div />}
          {onDeepDive && (
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 gap-1.5 text-xs text-[var(--primary)] hover:bg-[var(--primary)]/10"
              onClick={() => onDeepDive(finding)}
              disabled={deepDiveLoading}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
                <path d="M11 8v6M8 11h6" />
              </svg>
              深入研究
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function ImportanceStars({ level }: { level: number }) {
  const max = 5
  const filled = Math.min(Math.max(level, 0), max)
  return (
    <div className="flex items-center gap-0.5 shrink-0" title={`重要性: ${filled}/${max}`}>
      {Array.from({ length: max }).map((_, i) => (
        <svg
          key={i}
          className={`w-3 h-3 ${i < filled ? "text-[var(--warning)]" : "text-[var(--gray-200)]"}`}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
        </svg>
      ))}
    </div>
  )
}

function formatSourceUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.hostname.replace("www.", "")
  } catch {
    return url.slice(0, 30)
  }
}
