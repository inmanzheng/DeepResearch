import { Link } from "react-router-dom"
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn, formatRelativeTime } from "@/lib/utils"
import type { ResearchTask, ResearchStatus } from "@/types"

const INTERVAL_LABELS: Record<string, string> = {
  "30m": "30 分钟",
  "1d": "每天",
  "3d": "每 3 天",
  "7d": "每 7 天",
}

const statusConfig: Record<ResearchStatus, { label: string; variant: "info" | "warning" | "success" | "secondary" | "destructive"; dot: string }> = {
  decomposing: { label: "分析方向", variant: "info", dot: "bg-[var(--info)]" },
  awaiting_direction: { label: "⚡ 待确认方向", variant: "warning", dot: "bg-[var(--warning)]" },
  searching: { label: "搜索中", variant: "info", dot: "bg-[var(--info)]" },
  awaiting_selection: { label: "⚡ 待选择", variant: "warning", dot: "bg-[var(--warning)]" },
  deep_diving: { label: "深入研究中", variant: "info", dot: "bg-[var(--primary)]" },
  reporting: { label: "生成报告中", variant: "info", dot: "bg-[var(--info)]" },
  completed: { label: "已完成", variant: "success", dot: "bg-[var(--success)]" },
  failed: { label: "失败", variant: "destructive", dot: "bg-[var(--destructive)]" },
  // Prompt 模式状态
  prompt_decompose_ready: { label: "💬 待复制 Prompt", variant: "warning", dot: "bg-[var(--warning)]" },
  awaiting_decompose_result: { label: "💬 待导入结果", variant: "warning", dot: "bg-[var(--warning)]" },
  prompt_search_ready: { label: "💬 待复制搜索 Prompt", variant: "warning", dot: "bg-[var(--warning)]" },
  awaiting_search_result: { label: "💬 待导入搜索结果", variant: "warning", dot: "bg-[var(--warning)]" },
  prompt_deepdive_ready: { label: "💬 待复制研究 Prompt", variant: "warning", dot: "bg-[var(--warning)]" },
  awaiting_deepdive_result: { label: "💬 待导入研究结果", variant: "warning", dot: "bg-[var(--warning)]" },
  prompt_report_ready: { label: "💬 待复制报告 Prompt", variant: "warning", dot: "bg-[var(--warning)]" },
  awaiting_report_result: { label: "💬 待导入报告", variant: "warning", dot: "bg-[var(--warning)]" },
}

interface ResearchCardProps {
  task: ResearchTask
}

export function ResearchCard({ task }: ResearchCardProps) {
  const status = statusConfig[task.status] || statusConfig.searching

  return (
    <Link to={`/research/${task.id}`} className="block group">
      <Card
        elevation={1}
        className={cn(
          "h-full transition-all duration-200 hover:shadow-[var(--shadow-elevation-2)] hover:translate-y-[-1px] cursor-pointer",
          task.status === "awaiting_selection" && "border-amber-200 bg-amber-50/30",
          task.status === "awaiting_direction" && "border-amber-200 bg-amber-50/30",
          task.status.startsWith("prompt_") && "border-purple-200 bg-purple-50/30",
          task.status.startsWith("awaiting_") && task.status.endsWith("_result") && "border-purple-200 bg-purple-50/30"
        )}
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
            {task.schedule?.enabled && (
              <Badge variant="info" className="text-[11px] font-normal gap-1">
                <svg className="w-3 h-3 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 2.1l4 4-4 4" />
                  <path d="M3 12.2v-2a4 4 0 0 1 4-4h12.8M7 21.9l-4-4 4-4" />
                  <path d="M21 11.8v2a4 4 0 0 1-4 4H4.2" />
                </svg>
                {INTERVAL_LABELS[task.schedule.interval] || task.schedule.interval}
                {task.schedule.paused && " · 已暂停"}
              </Badge>
            )}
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
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {formatRelativeTime(task.createdAt)}
            </span>
            {task.schedule?.enabled && task.schedule.completedCycles > 0 && (
              <span className="text-[10px] text-blue-500/70">
                · 已循环 {task.schedule.completedCycles} 次
              </span>
            )}
          </div>
          {task.status === "awaiting_direction" ? (
            <span className="text-xs text-amber-600 font-medium flex items-center gap-1">
              立即确认搜索方向 →
            </span>
          ) : task.status === "awaiting_selection" ? (
            <span className="text-xs text-amber-600 font-medium flex items-center gap-1">
              立即查看搜索结果 →
            </span>
          ) : (
            <span className="text-xs text-[var(--link)] opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
              查看详情
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </span>
          )}
        </CardFooter>
      </Card>
    </Link>
  )
}
