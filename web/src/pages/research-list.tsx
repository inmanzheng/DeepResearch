import { useState, useMemo } from "react"
import { Link } from "react-router-dom"
import { useResearches } from "@/hooks/use-researches"
import { ResearchCard } from "@/components/research/research-card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import type { ResearchTask } from "@/types"

type FilterTab = "all" | "running" | "completed"

export default function ResearchList() {
  const { tasks, loading, error, refetch } = useResearches()
  const [activeTab, setActiveTab] = useState<FilterTab>("all")
  const [searchQuery, setSearchQuery] = useState("")

  const filteredTasks = useMemo(() => {
    let result = tasks

    // 按状态筛选
    if (activeTab === "running") {
      result = result.filter((t) => t.status === "running" || t.status === "paused")
    } else if (activeTab === "completed") {
      result = result.filter((t) => t.status === "completed" || t.status === "failed" || t.status === "stopped")
    }

    // 按搜索关键词筛选
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      result = result.filter(
        (t) =>
          t.topic.toLowerCase().includes(query) ||
          t.purpose?.toLowerCase().includes(query) ||
          t.role?.toLowerCase().includes(query)
      )
    }

    return result
  }, [tasks, activeTab, searchQuery])

  const counts = useMemo(() => {
    return {
      all: tasks.length,
      running: tasks.filter((t) => t.status === "running" || t.status === "paused").length,
      completed: tasks.filter((t) => t.status === "completed" || t.status === "failed" || t.status === "stopped").length,
    }
  }, [tasks])

  return (
    <div className="max-w-6xl mx-auto px-6 py-6">
      {/* 页面标题区域 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">深度研究</h1>
          <p className="text-sm text-muted-foreground mt-1">
            AI 驱动的多维度深度研究平台，从搜索到洞察一站式完成
          </p>
        </div>
        <Link to="/new">
          <Button size="lg" className="gap-2">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M12 5v14M5 12h14" />
            </svg>
            新建研究
          </Button>
        </Link>
      </div>

      {/* Tabs 筛选 + 搜索 */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as FilterTab)}>
        <div className="flex items-center justify-between gap-4 mb-5">
          <TabsList>
            <TabsTrigger value="all">
              全部研究
              {counts.all > 0 && (
                <span className="ml-1.5 text-[11px] bg-[var(--gray-alpha-100)] text-muted-foreground rounded px-1.5 py-0.5 font-normal">
                  {counts.all}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="running">
              进行中
              {counts.running > 0 && (
                <span className="ml-1.5 text-[11px] bg-[var(--info)]/10 text-[var(--info)] rounded px-1.5 py-0.5 font-normal">
                  {counts.running}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="completed">
              已完成
              {counts.completed > 0 && (
                <span className="ml-1.5 text-[11px] bg-[var(--success)]/10 text-[var(--success)] rounded px-1.5 py-0.5 font-normal">
                  {counts.completed}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <Input
            placeholder="搜索研究课题..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="max-w-[260px]"
            prefixIcon={
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
            }
          />
        </div>

        {/* 加载状态 */}
        {loading && (
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <svg className="w-8 h-8 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span className="text-sm text-muted-foreground">加载中...</span>
            </div>
          </div>
        )}

        {/* 错误状态 */}
        {error && !loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-12 h-12 rounded-full bg-[var(--destructive)]/10 flex items-center justify-center">
              <svg className="w-6 h-6 text-[var(--destructive)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4M12 16h.01" />
              </svg>
            </div>
            <p className="text-sm text-muted-foreground">加载失败：{error}</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              重试
            </Button>
          </div>
        )}

        {/* 内容区域 */}
        {!loading && !error && (
          <>
            <TabsContent value="all">
              <ResearchGrid tasks={filteredTasks} />
            </TabsContent>
            <TabsContent value="running">
              <ResearchGrid tasks={filteredTasks} emptyText="暂无进行中的研究" />
            </TabsContent>
            <TabsContent value="completed">
              <ResearchGrid tasks={filteredTasks} emptyText="暂无已完成的研究" />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}

function ResearchGrid({ tasks, emptyText = "暂无研究课题" }: { tasks: ResearchTask[]; emptyText?: string }) {
  if (tasks.length === 0) {
    return <EmptyState message={emptyText} />
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {tasks.map((task) => (
        <ResearchCard key={task.id} task={task} />
      ))}
    </div>
  )
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-16 h-16 rounded-2xl bg-[var(--gray-100)] flex items-center justify-center">
        <svg className="w-8 h-8 text-muted-foreground opacity-50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="M9 14h.01M13 14h.01M9 11h.01M13 11h.01M9 17h.01M13 17h.01" />
        </svg>
      </div>
      <div className="text-center">
        <p className="text-sm text-muted-foreground">{message}</p>
        <p className="text-xs text-muted-foreground/60 mt-1">开始你的第一个深度研究吧</p>
      </div>
      <Link to="/new">
        <Button variant="outline" size="sm" className="mt-2 gap-1.5">
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M12 5v14M5 12h14" />
          </svg>
          开始研究
        </Button>
      </Link>
    </div>
  )
}
