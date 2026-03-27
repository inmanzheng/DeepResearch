import { useMemo } from "react"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import type { ProgressEvent } from "@/types"

interface ProgressPanelProps {
  events: ProgressEvent[]
  latestEvent: ProgressEvent | null
  connected: boolean
}

export function ProgressPanel({ events, latestEvent, connected }: ProgressPanelProps) {
  const state = useMemo(() => {
    let currentRound = 0
    let totalRounds = 0
    let searchCompleted = 0
    let searchTotal = 0
    let currentKeyword = ""
    let dimensions = 0
    let queries = 0
    let insights = 0
    let totalCollected = 0
    let filterAccepted = 0
    let filterRejected = 0
    let filterAcceptRate = 0
    let currentCycle = 0
    let nextCycleIn = 0
    let isPaused = false
    const searchKeywords: string[] = []

    for (const e of events) {
      switch (e.type) {
        case "cycle_start":
          currentCycle = e.cycle ?? 0
          isPaused = false
          break
        case "cycle_complete":
          break
        case "cycle_waiting":
          nextCycleIn = e.nextCycleIn ?? 0
          break
        case "round_start":
          currentRound = e.round ?? 0
          totalRounds = e.totalRounds ?? 0
          searchCompleted = 0
          searchTotal = 0
          break
        case "decompose_done":
          dimensions = e.dimensions ?? 0
          queries = e.queries ?? 0
          searchTotal = queries
          break
        case "search_progress":
          searchCompleted = e.completed ?? 0
          searchTotal = e.total ?? 0
          currentKeyword = e.keyword ?? ""
          if (currentKeyword && !searchKeywords.includes(currentKeyword)) {
            searchKeywords.push(currentKeyword)
          }
          break
        case "search_collected":
          totalCollected = e.totalResults ?? 0
          break
        case "filter_done":
          filterAccepted = e.accepted ?? 0
          filterRejected = e.rejected ?? 0
          filterAcceptRate = e.acceptRate ?? 0
          break
        case "analysis_done":
          insights = e.insights ?? 0
          break
        case "paused":
          isPaused = true
          break
        case "resumed":
          isPaused = false
          break
      }
    }

    return {
      currentRound, totalRounds, searchCompleted, searchTotal, currentKeyword,
      dimensions, queries, insights, searchKeywords,
      totalCollected, filterAccepted, filterRejected, filterAcceptRate,
      currentCycle, nextCycleIn, isPaused,
    }
  }, [events])

  const progressPercent = state.searchTotal > 0 ? (state.searchCompleted / state.searchTotal) * 100 : 0

  return (
    <Card elevation={2} className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            {state.isPaused ? (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--warning)]" />
                </span>
                研究已暂停
              </>
            ) : (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--info)] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--info)]" />
                </span>
                研究进行中
              </>
            )}
          </CardTitle>
          <div className="flex items-center gap-2">
            {state.currentCycle > 0 && (
              <Badge variant="muted" className="text-xs">
                循环 #{state.currentCycle}
              </Badge>
            )}
            <Badge variant="info" className="text-xs">
              第 {state.currentRound} / {state.totalRounds} 轮
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {/* 进度条 */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>搜索进度</span>
            <span>{state.searchCompleted} / {state.searchTotal}</span>
          </div>
          <Progress value={progressPercent} />
        </div>

        {/* 当前状态 */}
        {latestEvent && (
          <div className="rounded-md bg-[var(--gray-50)] p-3">
            <EventStatus event={latestEvent} state={state} />
          </div>
        )}

        {/* 搜索关键词滚动区 */}
        {state.searchKeywords.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground">搜索关键词</p>
            <div className="max-h-32 overflow-y-auto flex flex-wrap gap-1.5">
              {state.searchKeywords.slice(-20).map((kw, i) => (
                <Badge key={i} variant="muted" className="text-[11px] font-normal animate-in fade-in slide-in-from-bottom-1 duration-300">
                  {kw}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* 连接状态 */}
        {!connected && events.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            正在重新连接...
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function EventStatus({ event, state }: {
  event: ProgressEvent
  state: {
    dimensions: number; queries: number; insights: number; currentKeyword: string
    totalCollected: number; filterAccepted: number; filterRejected: number; filterAcceptRate: number
    currentCycle: number; nextCycleIn: number; isPaused: boolean
  }
}) {
  switch (event.type) {
    case "cycle_start":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--primary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0118.8-4.3M22 12.5a10 10 0 01-18.8 4.3" />
          </svg>
          <span className="text-foreground">
            开始第 <span className="font-medium">{event.cycle}</span> 轮研究循环
          </span>
        </div>
      )
    case "cycle_complete":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20,6 9,17 4,12" />
          </svg>
          <span className="text-foreground">
            第 {event.cycle} 轮循环完成，累计 <span className="font-medium">{event.totalSearches}</span> 条搜索，
            <span className="font-medium">{event.totalInsights}</span> 条洞察
          </span>
        </div>
      )
    case "cycle_waiting":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--info)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12,6 12,12 16,14" />
          </svg>
          <span className="text-foreground">
            等待 <span className="font-medium">{formatWaitTime(state.nextCycleIn)}</span> 后开始下一轮循环...
          </span>
        </div>
      )
    case "paused":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--warning)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
          <span className="text-[var(--warning)] font-medium">研究已暂停，点击「继续研究」恢复</span>
        </div>
      )
    case "resumed":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="5,3 19,12 5,21" />
          </svg>
          <span className="text-[var(--success)] font-medium">研究已恢复</span>
        </div>
      )
    case "config_updated":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--info)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33" />
          </svg>
          <span className="text-foreground">参数已更新，将在下一轮搜索中生效</span>
        </div>
      )
    case "stopped":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--destructive)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="6" y="6" width="12" height="12" rx="1" />
          </svg>
          <span className="text-foreground">
            研究已停止{event.reason ? `：${event.reason}` : ""}
          </span>
        </div>
      )
    case "round_start":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--info)] animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0118.8-4.3M22 12.5a10 10 0 01-18.8 4.3" />
          </svg>
          <span className="text-foreground">正在启动新一轮搜索...</span>
        </div>
      )
    case "decompose_done":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20,6 9,17 4,12" />
          </svg>
          <span className="text-foreground">
            维度拆解完成：<span className="font-medium">{state.dimensions}</span> 个维度，
            <span className="font-medium">{state.queries}</span> 条搜索词
          </span>
        </div>
      )
    case "search_progress":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--info)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <span className="text-foreground truncate">
            正在搜索：<span className="font-medium">{state.currentKeyword}</span>
          </span>
        </div>
      )
    case "search_collected":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <span className="text-foreground">
            初步收集完成，共搜索到 <span className="font-medium">{state.totalCollected}</span> 条新闻/信息，正在进行角色视角筛选...
          </span>
        </div>
      )
    case "filter_done":
      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-sm">
            <svg className="w-4 h-4 text-[var(--warning)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="22,3 2,3 10,12.46 10,19 14,21 14,12.46" />
            </svg>
            <span className="text-foreground">
              角色视角筛选完成：保留 <span className="font-medium text-[var(--success)]">{state.filterAccepted}</span> 条，
              舍弃 <span className="font-medium text-[var(--destructive)]">{state.filterRejected}</span> 条
              <span className="text-muted-foreground ml-1">({state.filterAcceptRate}% 通过)</span>
            </span>
          </div>
        </div>
      )
    case "analysis_done":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20,6 9,17 4,12" />
          </svg>
          <span className="text-foreground">
            分析完成，提取 <span className="font-medium">{state.insights}</span> 条洞察
          </span>
        </div>
      )
    case "report_ready":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
            <polyline points="14,2 14,8 20,8" />
            <polyline points="16,13 12,17 8,13" />
          </svg>
          <span className="text-[var(--success)] font-medium">研究报告已生成！</span>
        </div>
      )
    case "error":
      return (
        <div className="flex items-center gap-2 text-sm">
          <svg className="w-4 h-4 text-[var(--destructive)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M15 9l-6 6M9 9l6 6" />
          </svg>
          <span className="text-[var(--destructive)]">
            {(event as { message?: string }).message || "研究过程中发生错误"}
          </span>
        </div>
      )
    default:
      return null
  }
}

function formatWaitTime(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`
  if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟`
  return `${(seconds / 3600).toFixed(1)} 小时`
}
