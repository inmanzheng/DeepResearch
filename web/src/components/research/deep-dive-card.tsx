import { Link } from "react-router-dom"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn, formatRelativeTime } from "@/lib/utils"
import type { DeepDiveTask } from "@/types"

const statusConfig = {
  running: { label: "研究中", variant: "info" as const, dot: "bg-[var(--info)]" },
  completed: { label: "已完成", variant: "success" as const, dot: "bg-[var(--success)]" },
  failed: { label: "失败", variant: "destructive" as const, dot: "bg-[var(--destructive)]" },
}

interface DeepDiveCardProps {
  dive: DeepDiveTask
  researchId: string
}

export function DeepDiveCard({ dive, researchId }: DeepDiveCardProps) {
  const status = statusConfig[dive.status]

  return (
    <Link to={`/research/${researchId}/deep-dive/${dive.id}`} className="block group">
      <Card
        elevation={1}
        className="transition-all duration-200 hover:shadow-[var(--shadow-elevation-2)] hover:translate-y-[-1px] cursor-pointer"
      >
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              {/* 标题 */}
              <h4 className="text-sm font-medium text-foreground leading-snug line-clamp-2 group-hover:text-[var(--primary)] transition-colors">
                {dive.topic}
              </h4>

              {/* 来源标记 */}
              <div className="flex items-center gap-2 mt-2">
                <Badge variant="muted" className="text-[11px] font-normal">
                  {dive.sourceType === "key-finding" ? "关键发现" : "深度洞察"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {formatRelativeTime(dive.createdAt)}
                </span>
              </div>

              {/* 原始内容摘要 */}
              <p className="text-xs text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                {dive.sourceFinding.content}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2 shrink-0">
              <Badge variant={status.variant} className="text-[11px]">
                <span className={cn("w-1.5 h-1.5 rounded-full mr-1.5 inline-block", status.dot)} />
                {status.label}
              </Badge>

              {/* 查看箭头 */}
              <span className="text-xs text-[var(--link)] opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 mt-1">
                查看
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
