import { Link } from "react-router-dom"
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn, formatRelativeTime } from "@/lib/utils"
import type { ResearchTask } from "@/types"

const statusConfig = {
  running: { label: "进行中", variant: "info" as const, dot: "bg-[var(--info)]" },
  paused: { label: "已暂停", variant: "warning" as const, dot: "bg-[var(--warning)]" },
  completed: { label: "已完成", variant: "success" as const, dot: "bg-[var(--success)]" },
  stopped: { label: "已停止", variant: "secondary" as const, dot: "bg-[var(--gray-200)]" },
  failed: { label: "失败", variant: "destructive" as const, dot: "bg-[var(--destructive)]" },
}

interface ResearchCardProps {
  task: ResearchTask
}

export function ResearchCard({ task }: ResearchCardProps) {
  const status = statusConfig[task.status]

  return (
    <Link to={`/research/${task.id}`} className="block group">
      <Card
        elevation={1}
        className="h-full transition-all duration-200 hover:shadow-[var(--shadow-elevation-2)] hover:translate-y-[-1px] cursor-pointer"
      >
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-base leading-snug line-clamp-2 group-hover:text-[var(--primary)] transition-colors">
              {task.topic}
            </CardTitle>
            <Badge variant={status.variant} className="shrink-0 text-[11px]">
              <span className={cn("w-1.5 h-1.5 rounded-full mr-1.5 inline-block", status.dot)} />
              {status.label}
            </Badge>
          </div>
          {task.purpose && (
            <CardDescription className="line-clamp-2 mt-1">
              {task.purpose}
            </CardDescription>
          )}
        </CardHeader>

        <CardContent className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {task.rounds != null && (
              <Badge variant="muted" className="text-[11px] font-normal">
                <svg className="w-3 h-3 mr-1 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0118.8-4.3M22 12.5a10 10 0 01-18.8 4.3" />
                </svg>
                {task.rounds} 轮搜索
              </Badge>
            )}
            {task.totalSources != null && task.totalSources > 0 && (
              <Badge variant="muted" className="text-[11px] font-normal">
                <svg className="w-3 h-3 mr-1 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
                {task.totalSources} 来源
              </Badge>
            )}
            {task.insightCount != null && task.insightCount > 0 && (
              <Badge variant="muted" className="text-[11px] font-normal">
                <svg className="w-3 h-3 mr-1 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4M12 8h.01" />
                </svg>
                {task.insightCount} 洞察
              </Badge>
            )}
          </div>
        </CardContent>

        <CardFooter className="pt-0 pb-3 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(task.createdAt)}
          </span>
          <span className="text-xs text-[var(--link)] opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
            查看报告
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </span>
        </CardFooter>
      </Card>
    </Link>
  )
}
