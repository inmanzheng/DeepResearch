import { useState, useCallback, useEffect } from "react"
import { useParams, Link, useNavigate } from "react-router-dom"
import {
  useResearchDetail, fetchSearchResults, submitSelection, retryPhase,
  enableResearchSchedule, disableResearchSchedule, pauseResearchSchedule, resumeResearchSchedule,
  fetchDirections, confirmDirections, fetchSourcesList,
  importDecomposeResult, generateSearchPrompt, importSearchResult,
  generateDeepDivePrompt, importDeepDiveResult,
  generateReportPrompt, importReportResult,
  fetchCurrentPrompt,
} from "@/hooks/use-researches"
import { useSSE } from "@/hooks/use-sse"
import { useDeepDives, createDeepDive } from "@/hooks/use-deep-dive"
import { useProductDesigns, createProductDesign } from "@/hooks/use-product-design"
import { PhaseStepper } from "@/components/research/phase-stepper"
import { SearchResultSelector } from "@/components/research/search-result-selector"
import { ProgressPanel } from "@/components/research/progress-panel"
import { ReportView } from "@/components/research/report-view"
import { DeepDiveCard } from "@/components/research/deep-dive-card"
import { ProductDesignCard } from "@/components/research/product-design-card"
import { DirectionEditor } from "@/components/research/direction-editor"
import { PromptDisplay } from "@/components/research/prompt-display"
import { ResultImporter } from "@/components/research/result-importer"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Target, Palette, RefreshCw, Loader2, Repeat, Pause, Play, X, Compass } from "lucide-react"
import type { SearchResultItem, ResearchStatus, KeyFinding, ProgressEvent, ScheduleInterval, ScheduleConfig, SearchDimension, SearchSource, SourceMeta, PromptPackage } from "@/types"
import type { InsightData } from "@/components/research/insight-card"

const FUN_TIPS = [
  "AI 正在阅读来自多个信息源的新闻...",
  "正在从不同维度拆解你的研究课题...",
  "搜索引擎正在全力运转中...",
  "正在筛选与你的调研目的最相关的内容...",
  "AI 正在以你选定的角色视角分析信息...",
]

export default function ResearchDetail() {
  const { id } = useParams<{ id: string }>()
  const { detail, loading, error, refetch } = useResearchDetail(id)
  const navigate = useNavigate()

  // SSE 连接：decomposing/搜索中/深入研究中/报告生成中都需要连接
  const isSSEActive = detail?.task.status === "decomposing" ||
    detail?.task.status === "searching" ||
    detail?.task.status === "deep_diving" ||
    detail?.task.status === "reporting"
  const { events, connected, latestEvent } = useSSE(id, isSSEActive)

  const { dives, refetch: refetchDives } = useDeepDives(id)
  const { designs } = useProductDesigns(id)

  // 搜索结果（等待选择阶段用）
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([])
  const [searchResultsLoading, setSearchResultsLoading] = useState(false)
  const [selectionSubmitting, setSelectionSubmitting] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [designLoading, setDesignLoading] = useState(false)
  const [deepDiveLoading, setDeepDiveLoading] = useState(false)
  const [funTipIndex, setFunTipIndex] = useState(0)

  // 搜索方向相关状态
  const [directions, setDirections] = useState<SearchDimension[]>([])
  const [directionsLoading, setDirectionsLoading] = useState(false)
  const [directionConfirming, setDirectionConfirming] = useState(false)
  const [availableSources, setAvailableSources] = useState<SourceMeta[]>([])

  // ── Prompt 模式状态 ──
  const [currentPrompt, setCurrentPrompt] = useState<PromptPackage | null>(null)
  const [promptLoading, setPromptLoading] = useState(false)

  // Prompt 模式：页面加载/刷新时自动恢复当前 Prompt
  const PROMPT_READY_STATUSES = [
    'prompt_decompose_ready', 'prompt_search_ready',
    'prompt_deepdive_ready', 'prompt_report_ready',
  ]
  useEffect(() => {
    if (!id || !detail) return
    // 仅在 prompt_*_ready 状态且 currentPrompt 为空时加载
    if (PROMPT_READY_STATUSES.includes(detail.task.status) && !currentPrompt) {
      fetchCurrentPrompt(id)
        .then((prompt) => {
          if (prompt) setCurrentPrompt(prompt)
        })
        .catch((err) => console.error("恢复 Prompt 失败:", err))
    }
  }, [id, detail?.task.status]) // eslint-disable-line react-hooks/exhaustive-deps
  // 趣味提示轮播
  useEffect(() => {
    if (detail?.task.status !== "searching") return
    const timer = setInterval(() => {
      setFunTipIndex((i) => (i + 1) % FUN_TIPS.length)
    }, 4000)
    return () => clearInterval(timer)
  }, [detail?.task.status])

  // 搜索方向生成完成后自动加载
  useEffect(() => {
    if (detail?.task.status === "awaiting_direction" && id && directions.length === 0) {
      setDirectionsLoading(true)
      Promise.all([
        fetchDirections(id),
        fetchSourcesList(),
      ])
        .then(([dims, sources]) => {
          setDirections(dims)
          setAvailableSources(sources)
        })
        .catch((err) => console.error("获取搜索方向失败:", err))
        .finally(() => setDirectionsLoading(false))
    }
  }, [detail?.task.status, id, directions.length])

  // SSE 事件监听：方向分解完成后自动刷新
  useEffect(() => {
    if (latestEvent?.type === "direction_ready") {
      refetch()
    }
  }, [latestEvent?.type === "direction_ready"])

  // 搜索完成后自动加载搜索结果
  useEffect(() => {
    if (detail?.task.status === "awaiting_selection" && id && searchResults.length === 0) {
      setSearchResultsLoading(true)
      fetchSearchResults(id)
        .then(setSearchResults)
        .catch((err) => console.error("获取搜索结果失败:", err))
        .finally(() => setSearchResultsLoading(false))
    }
  }, [detail?.task.status, id, searchResults.length])

  // SSE 事件监听：搜索完成后自动刷新
  useEffect(() => {
    if (latestEvent?.type === "search_phase_done" || latestEvent?.type === "report_ready") {
      refetch()
    }
    if (latestEvent?.type === "deep_dive_phase_done") {
      refetch()
    }
  }, [latestEvent, refetch])

  // 确认搜索方向
  const handleConfirmDirections = useCallback(async (
    editedDimensions: SearchDimension[],
    userNotes?: string,
    customSources?: SearchSource[],
  ) => {
    if (!id) return
    setDirectionConfirming(true)
    confirmDirections(id, { dimensions: editedDimensions, userNotes, customSources })
      .then(() => refetch())
      .catch((err) => console.error("确认搜索方向失败:", err))
      .finally(() => setDirectionConfirming(false))
  }, [id, refetch])

  // ── Prompt 模式：确认方向后生成搜索 Prompt ──
  const handleConfirmDirectionsForPrompt = useCallback(async (
    editedDimensions: SearchDimension[],
    _userNotes?: string,
    customSources?: SearchSource[],
  ) => {
    if (!id) return
    setPromptLoading(true)
    generateSearchPrompt(id, editedDimensions, customSources)
      .then((data) => {
        setCurrentPrompt(data.prompt)
        refetch()
      })
      .catch((err) => console.error("生成搜索 Prompt 失败:", err))
      .finally(() => setPromptLoading(false))
  }, [id, refetch])

  // Prompt 模式：导入方向分解结果
  const handleImportDecompose = useCallback(async (jsonText: string) => {
    if (!id) return { success: false, error: "缺少任务 ID" }
    const result = await importDecomposeResult(id, jsonText)
    if (result.success) {
      refetch()
    }
    return result
  }, [id, refetch])

  // Prompt 模式：导入搜索结果
  const handleImportSearch = useCallback(async (jsonText: string) => {
    if (!id) return { success: false, error: "缺少任务 ID" }
    const result = await importSearchResult(id, jsonText)
    if (result.success) {
      refetch()
    }
    return result
  }, [id, refetch])

  // Prompt 模式：选中搜索结果后生成深入研究 Prompt
  const handleSubmitSelectionForPrompt = useCallback(async (selectedIds: string[]) => {
    if (!id) return
    setPromptLoading(true)
    generateDeepDivePrompt(id, selectedIds)
      .then((data) => {
        setCurrentPrompt(data.prompt)
        refetch()
      })
      .catch((err) => console.error("生成深入研究 Prompt 失败:", err))
      .finally(() => setPromptLoading(false))
  }, [id, refetch])

  // Prompt 模式：导入深入研究结果
  const handleImportDeepDive = useCallback(async (jsonText: string) => {
    if (!id) return { success: false, error: "缺少任务 ID" }
    const result = await importDeepDiveResult(id, jsonText)
    if (result.success) {
      // 深入研究导入成功后，自动生成报告 Prompt
      setPromptLoading(true)
      generateReportPrompt(id)
        .then((data) => {
          setCurrentPrompt(data.prompt)
          refetch()
        })
        .catch((err) => console.error("生成报告 Prompt 失败:", err))
        .finally(() => setPromptLoading(false))
    }
    return result
  }, [id, refetch])

  // Prompt 模式：导入报告结果
  const handleImportReport = useCallback(async (jsonText: string) => {
    if (!id) return { success: false, error: "缺少任务 ID" }
    const result = await importReportResult(id, jsonText)
    if (result.success) {
      refetch()
    }
    return result
  }, [id, refetch])

  // 提交用户选择
  const handleSubmitSelection = useCallback(async (selectedIds: string[]) => {
    if (!id) return
    setSelectionSubmitting(true)
    submitSelection(id, selectedIds)
      .then(() => refetch())
      .catch((err) => console.error("提交选择失败:", err))
      .finally(() => setSelectionSubmitting(false))
  }, [id, refetch])

  // 重试失败的阶段
  const handleRetry = useCallback(async () => {
    if (!id) return
    setRetrying(true)
    retryPhase(id)
      .then(() => refetch())
      .catch((err) => console.error("重试失败:", err))
      .finally(() => setRetrying(false))
  }, [id, refetch])

  // 从研究报告生成产品方案
  const handleCreateDesign = useCallback(async () => {
    if (!id) return
    setDesignLoading(true)
    createProductDesign(id, { sourceType: "research", sourceId: id })
      .then(({ designId }) => navigate(`/research/${id}/product-design/${designId}`))
      .catch((err) => console.error("创建产品方案失败:", err))
      .finally(() => setDesignLoading(false))
  }, [id, navigate])

  // 从关键发现触发深入研究
  const handleDeepDiveFromFinding = useCallback(async (finding: KeyFinding) => {
    if (!id) return
    setDeepDiveLoading(true)
    createDeepDive(id, {
      sourceType: "key-finding",
      sourceFinding: { title: finding.title, content: finding.content, sources: finding.sources },
    })
      .then(({ diveId }) => { refetchDives(); navigate(`/research/${id}/deep-dive/${diveId}`) })
      .catch((err) => console.error("创建深入研究失败:", err))
      .finally(() => setDeepDiveLoading(false))
  }, [id, navigate, refetchDives])

  // 从洞察触发深入研究
  const handleDeepDiveFromInsight = useCallback(async (insight: InsightData) => {
    if (!id) return
    setDeepDiveLoading(true)
    createDeepDive(id, {
      sourceType: "insight",
      sourceFinding: {
        title: insight.source.title,
        content: insight.soWhat,
        sources: [insight.source.url],
        relevanceScore: insight.relevanceScore,
      },
    })
      .then(({ diveId }) => { refetchDives(); navigate(`/research/${id}/deep-dive/${diveId}`) })
      .catch((err) => console.error("创建深入研究失败:", err))
      .finally(() => setDeepDiveLoading(false))
  }, [id, navigate, refetchDives])

  // 加载/错误状态
  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="text-sm text-muted-foreground">加载研究详情...</span>
        </div>
      </div>
    )
  }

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
        <Link to="/"><Button variant="outline" size="sm">返回列表</Button></Link>
      </div>
    )
  }

  const { task, report } = detail

  // 判断当前任务是否处于 Prompt 模式
  const isPromptMode = [
    'prompt_decompose_ready', 'awaiting_decompose_result',
    'prompt_search_ready', 'awaiting_search_result',
    'prompt_deepdive_ready', 'awaiting_deepdive_result',
    'prompt_report_ready', 'awaiting_report_result',
  ].includes(task.status) || (
    // awaiting_direction / awaiting_selection 两种模式都可能出现
    // 通过是否有 currentPrompt 或前一个状态来判断
    (task.status === 'awaiting_direction' || task.status === 'awaiting_selection') && currentPrompt !== null
  )

  return (
    <div className="max-w-5xl mx-auto px-6 py-6">
      {/* 面包屑 */}
      <nav className="flex items-center gap-1.5 text-sm mb-5">
        <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">研究列表</Link>
        <svg className="w-3.5 h-3.5 text-muted-foreground/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 18l6-6-6-6" />
        </svg>
        <span className="text-foreground font-medium line-clamp-1">{task.topic}</span>
      </nav>

      {/* 标题 + 状态 */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground leading-snug">{task.topic}</h1>
          {task.purpose && <p className="text-sm text-muted-foreground mt-1.5">{task.purpose}</p>}
        </div>
        <StatusBadge status={task.status} />
      </div>

      {/* 阶段指示器 */}
      <PhaseStepper status={task.status} />

      {/* 定时循环状态面板 */}
      {task.schedule?.enabled && (
        <SchedulePanel
          taskId={id!}
          schedule={task.schedule}
          onUpdate={refetch}
        />
      )}

      {/* 阶段内容区 */}
      <div className="mt-6">
        {/* 正在分解搜索方向 */}
        {task.status === "decomposing" && (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="relative">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 flex items-center justify-center">
                <Compass className="w-7 h-7 text-amber-600 animate-spin" style={{ animationDuration: "3s" }} />
              </div>
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center">
                <Loader2 className="w-3 h-3 text-white animate-spin" />
              </span>
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-900">AI 正在分析搜索方向...</p>
              <p className="text-xs text-gray-500 mt-1">根据研究主题和角色，拆解出多维度搜索方向</p>
            </div>
          </div>
        )}

        {/* 等待确认搜索方向（传统模式） */}
        {task.status === "awaiting_direction" && !isPromptMode && (
          directionsLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                <span className="text-sm text-muted-foreground">加载搜索方向...</span>
              </div>
            </div>
          ) : (
            <DirectionEditor
              dimensions={directions}
              onConfirm={handleConfirmDirections}
              isSubmitting={directionConfirming}
              availableSources={availableSources}
            />
          )
        )}

        {/* 搜索中 */}
        {task.status === "searching" && id && (
          <SearchingPhase events={events} latestEvent={latestEvent} connected={connected} funTip={FUN_TIPS[funTipIndex]} />
        )}

        {/* 等待选择（传统模式） */}
        {task.status === "awaiting_selection" && !isPromptMode && (
          searchResultsLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                <span className="text-sm text-muted-foreground">加载搜索结果...</span>
              </div>
            </div>
          ) : (
            <SearchResultSelector
              items={searchResults}
              onSubmit={handleSubmitSelection}
              isSubmitting={selectionSubmitting}
            />
          )
        )}

        {/* 深入研究中 */}
        {task.status === "deep_diving" && (
          <DeepDivingPhase events={events} latestEvent={latestEvent} />
        )}

        {/* 生成报告中 */}
        {task.status === "reporting" && (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="relative">
              <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
              <span className="absolute inset-0 rounded-full animate-ping bg-blue-400 opacity-10" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-900">正在生成研究报告...</p>
              <p className="text-xs text-gray-500 mt-1">AI 正在整合所有研究发现，生成结构化报告</p>
            </div>
          </div>
        )}

        {/* 已完成 */}
        {task.status === "completed" && report && (
          <div className="flex flex-col gap-6">
            <ReportView
              report={report}
              onDeepDiveFromFinding={handleDeepDiveFromFinding}
              onDeepDiveFromInsight={handleDeepDiveFromInsight}
              deepDiveLoading={deepDiveLoading}
            />

            {/* 深入研究列表 */}
            {dives.length > 0 && (
              <section>
                <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                  深入研究
                  <Badge variant="muted" className="text-[11px] font-normal">{dives.length}</Badge>
                </h2>
                <div className="flex flex-col gap-3">
                  {dives.map((dive) => <DeepDiveCard key={dive.id} dive={dive} researchId={id!} />)}
                </div>
              </section>
            )}

            {/* 产品方案列表 */}
            {designs.length > 0 && (
              <section>
                <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                  产品方案
                  <Badge variant="muted" className="text-[11px] font-normal">{designs.length}</Badge>
                </h2>
                <div className="flex flex-col gap-3">
                  {designs.map((d) => <ProductDesignCard key={d.id} design={d} researchId={id!} />)}
                </div>
              </section>
            )}

            {/* 方案生成引导卡片 */}
            <DesignEntryCards onCreateDesign={handleCreateDesign} designLoading={designLoading} />
          </div>
        )}

        {/* ═══ Prompt 模式各阶段 ═══ */}

        {/* Prompt 模式：等待复制 Decompose Prompt */}
        {task.status === "prompt_decompose_ready" && currentPrompt && (
          <div className="space-y-6">
            <PromptDisplay
              prompt={currentPrompt}
              stageLabel="复制以下 Prompt 到 CodeBuddy"
              stageDescription="CodeBuddy 将根据研究主题和角色，拆解出多维度搜索方向。执行完成后将返回的 JSON 粘贴到下方。"
            />
            <ResultImporter
              stage="decompose"
              stageLabel="导入方向分解结果"
              onImport={handleImportDecompose}
            />
          </div>
        )}

        {/* Prompt 模式：等待导入 Decompose 结果 */}
        {task.status === "awaiting_decompose_result" && (
          <div className="space-y-6">
            <ResultImporter
              stage="decompose"
              stageLabel="导入方向分解结果"
              onImport={handleImportDecompose}
            />
          </div>
        )}

        {/* Prompt 模式：确认方向（复用 DirectionEditor，但 confirm 后生成搜索 Prompt） */}
        {task.status === "awaiting_direction" && isPromptMode && (
          directionsLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                <span className="text-sm text-muted-foreground">加载搜索方向...</span>
              </div>
            </div>
          ) : (
            <DirectionEditor
              dimensions={directions}
              onConfirm={isPromptMode ? handleConfirmDirectionsForPrompt : handleConfirmDirections}
              isSubmitting={directionConfirming || promptLoading}
              availableSources={availableSources}
            />
          )
        )}

        {/* Prompt 模式：等待复制 Search Prompt */}
        {task.status === "prompt_search_ready" && currentPrompt && (
          <div className="space-y-6">
            <PromptDisplay
              prompt={currentPrompt}
              stageLabel="复制搜索执行 Prompt 到 CodeBuddy"
              stageDescription="CodeBuddy 将在多个平台执行搜索并筛选分析，执行完成后将返回的 JSON 粘贴到下方。"
            />
            <ResultImporter
              stage="search"
              stageLabel="导入搜索结果"
              onImport={handleImportSearch}
            />
          </div>
        )}

        {/* Prompt 模式：等待导入搜索结果 */}
        {task.status === "awaiting_search_result" && (
          <div className="space-y-6">
            <ResultImporter
              stage="search"
              stageLabel="导入搜索结果"
              onImport={handleImportSearch}
            />
          </div>
        )}

        {/* Prompt 模式：等待选择搜索结果（复用 SearchResultSelector，但 submit 后生成 DeepDive Prompt） */}
        {task.status === "awaiting_selection" && isPromptMode && (
          searchResultsLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                <span className="text-sm text-muted-foreground">加载搜索结果...</span>
              </div>
            </div>
          ) : (
            <SearchResultSelector
              items={searchResults}
              onSubmit={isPromptMode ? handleSubmitSelectionForPrompt : handleSubmitSelection}
              isSubmitting={selectionSubmitting || promptLoading}
            />
          )
        )}

        {/* Prompt 模式：等待复制 DeepDive Prompt */}
        {task.status === "prompt_deepdive_ready" && currentPrompt && (
          <div className="space-y-6">
            <PromptDisplay
              prompt={currentPrompt}
              stageLabel="复制深入研究 Prompt 到 CodeBuddy"
              stageDescription="CodeBuddy 将对选中的搜索结果逐条进行深入搜索分析，执行完成后将返回的 JSON 粘贴到下方。"
            />
            <ResultImporter
              stage="deep_dive"
              stageLabel="导入深入研究结果"
              onImport={handleImportDeepDive}
            />
          </div>
        )}

        {/* Prompt 模式：等待导入深入研究结果 */}
        {task.status === "awaiting_deepdive_result" && (
          <div className="space-y-6">
            <ResultImporter
              stage="deep_dive"
              stageLabel="导入深入研究结果"
              onImport={handleImportDeepDive}
            />
          </div>
        )}

        {/* Prompt 模式：等待复制 Report Prompt */}
        {task.status === "prompt_report_ready" && currentPrompt && (
          <div className="space-y-6">
            <PromptDisplay
              prompt={currentPrompt}
              stageLabel="复制报告生成 Prompt 到 CodeBuddy"
              stageDescription="CodeBuddy 将整合所有研究数据生成结构化研究报告，执行完成后将返回的 JSON 粘贴到下方。"
            />
            <ResultImporter
              stage="report"
              stageLabel="导入研究报告"
              onImport={handleImportReport}
            />
          </div>
        )}

        {/* Prompt 模式：等待导入报告结果 */}
        {task.status === "awaiting_report_result" && (
          <div className="space-y-6">
            <ResultImporter
              stage="report"
              stageLabel="导入研究报告"
              onImport={handleImportReport}
            />
          </div>
        )}

        {/* 失败状态 */}
        {task.status === "failed" && (
          <FailedPhase
            failedAt={task.failedAt}
            failedReason={task.failedReason}
            onRetry={handleRetry}
            retrying={retrying}
          />
        )}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: ResearchStatus }) {
  const config: Record<ResearchStatus, { label: string; variant: "info" | "warning" | "success" | "destructive" }> = {
    decomposing: { label: "分析方向", variant: "info" },
    awaiting_direction: { label: "确认方向", variant: "warning" },
    searching: { label: "搜索中", variant: "info" },
    awaiting_selection: { label: "等待选择", variant: "warning" },
    deep_diving: { label: "深入研究中", variant: "info" },
    reporting: { label: "生成报告中", variant: "info" },
    completed: { label: "已完成", variant: "success" },
    failed: { label: "失败", variant: "destructive" },
    // Prompt 模式状态
    prompt_decompose_ready: { label: "待复制 Prompt", variant: "warning" },
    awaiting_decompose_result: { label: "待导入结果", variant: "warning" },
    prompt_search_ready: { label: "待复制搜索 Prompt", variant: "warning" },
    awaiting_search_result: { label: "待导入搜索结果", variant: "warning" },
    prompt_deepdive_ready: { label: "待复制研究 Prompt", variant: "warning" },
    awaiting_deepdive_result: { label: "待导入研究结果", variant: "warning" },
    prompt_report_ready: { label: "待复制报告 Prompt", variant: "warning" },
    awaiting_report_result: { label: "待导入报告", variant: "warning" },
  }
  const c = config[status]
  return c ? <Badge variant={c.variant} className="shrink-0">{c.label}</Badge> : null
}

/** 搜索阶段 UI：进度面板 + 骨架屏 + 趣味提示 */
function SearchingPhase({ events, latestEvent, connected, funTip }: {
  events: ProgressEvent[]
  latestEvent: ProgressEvent | null
  connected: boolean
  funTip: string
}) {
  return (
    <div className="space-y-4">
      <ProgressPanel events={events} latestEvent={latestEvent} connected={connected} />

      {/* 趣味提示 */}
      <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-blue-50 border border-blue-100">
        <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
        <p className="text-sm text-blue-700 animate-fade-in">{funTip}</p>
      </div>

      {/* 骨架屏 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-lg border border-gray-200 p-4 animate-pulse">
            <div className="h-4 bg-gray-200 rounded w-3/4 mb-3" />
            <div className="h-3 bg-gray-100 rounded w-full mb-2" />
            <div className="h-3 bg-gray-100 rounded w-5/6" />
            <div className="flex gap-2 mt-3">
              <div className="h-5 bg-gray-100 rounded-full w-16" />
              <div className="h-5 bg-gray-100 rounded-full w-12" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 深入研究阶段 UI：逐条进度面板 */
function DeepDivingPhase({ events, latestEvent }: {
  events: ProgressEvent[]
  latestEvent: ProgressEvent | null
}) {
  // 从 SSE 事件中提取深入研究进度
  const items = events
    .filter((e) => e.type === "deep_dive_item_start" || e.type === "deep_dive_item_done")
    .reduce<Map<string, { id: string; title: string; status: string; summary?: string }>>((map, e) => {
      const itemId = e.itemId || ""
      if (e.type === "deep_dive_item_start") {
        map.set(itemId, { id: itemId, title: e.title || "研究中...", status: "researching" })
      } else if (e.type === "deep_dive_item_done") {
        const existing = map.get(itemId)
        if (existing) {
          existing.status = "done"
          existing.summary = e.summary
        }
      }
      return map
    }, new Map())

  const itemList = Array.from(items.values())

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 mb-2">
        <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
        <span className="text-sm font-medium text-gray-700">
          正在对选中内容进行深入研究 ({itemList.filter((i) => i.status === "done").length}/{itemList.length})
        </span>
      </div>

      {itemList.map((item) => (
        <div
          key={item.id}
          className={`rounded-lg border p-4 transition-all duration-300 ${
            item.status === "done"
              ? "border-green-200 bg-green-50/50"
              : "border-blue-200 bg-blue-50/30"
          }`}
        >
          <div className="flex items-center gap-2">
            {item.status === "done" ? (
              <svg className="w-4 h-4 text-green-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20,6 9,17 4,12" />
              </svg>
            ) : (
              <Loader2 className="w-4 h-4 animate-spin text-blue-500 shrink-0" />
            )}
            <span className={`text-sm font-medium ${item.status === "done" ? "text-green-800" : "text-blue-800"}`}>
              {item.title}
            </span>
            <Badge
              className={`text-[10px] px-1.5 py-0 ml-auto ${
                item.status === "done"
                  ? "bg-green-100 text-green-700 border-green-200"
                  : "bg-blue-100 text-blue-700 border-blue-200"
              }`}
            >
              {item.status === "done" ? "已完成" : "研究中"}
            </Badge>
          </div>
          {item.summary && (
            <p className="mt-2 text-xs text-gray-600 pl-6 leading-relaxed">{item.summary}</p>
          )}
        </div>
      ))}

      {itemList.length === 0 && (
        <div className="flex flex-col items-center py-8 gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
          <span className="text-sm text-gray-500">正在准备深入研究...</span>
        </div>
      )}
    </div>
  )
}

/** 方案生成引导卡片 */
function DesignEntryCards({ onCreateDesign, designLoading }: {
  onCreateDesign: () => void
  designLoading: boolean
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
      <button
        type="button"
        onClick={onCreateDesign}
        disabled={designLoading}
        className="group text-left p-5 rounded-xl border-2 border-blue-100 bg-gradient-to-br from-blue-50 to-white hover:border-blue-300 hover:shadow-md transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shrink-0 shadow-sm">
            <Target className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 group-hover:text-blue-700 transition-colors">
              🎯 产品方案
            </h3>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              将研究发现转化为微信支付产品功能建议，包括 P0/P1/P2 优先级划分
            </p>
          </div>
        </div>
      </button>

      <div className="group text-left p-5 rounded-xl border-2 border-purple-100 bg-gradient-to-br from-purple-50 to-white opacity-70 cursor-not-allowed">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center shrink-0 shadow-sm">
            <Palette className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">🎨 设计方案</h3>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              基于研究洞察生成交互设计建议，可进一步生成可交互原型
            </p>
            <Badge variant="muted" className="text-[10px] mt-2">即将推出</Badge>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 失败阶段 UI */
function FailedPhase({ failedAt, failedReason, onRetry, retrying }: {
  failedAt?: string
  failedReason?: string
  onRetry: () => void
  retrying: boolean
}) {
  const phaseLabel = failedAt === "searching" ? "搜索阶段" : failedAt === "deep_diving" ? "深入研究阶段" : failedAt === "reporting" ? "报告生成阶段" : "未知阶段"

  return (
    <Card elevation={1} className="border-[var(--destructive)]/20">
      <CardContent className="p-6 flex flex-col items-center gap-4">
        <svg className="w-12 h-12 text-[var(--destructive)]/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="12" r="10" />
          <path d="M15 9l-6 6M9 9l6 6" />
        </svg>
        <div className="text-center">
          <p className="text-sm font-medium text-gray-900">
            {phaseLabel}发生错误
          </p>
          {failedReason && (
            <p className="text-xs text-gray-500 mt-1 max-w-md">{failedReason}</p>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={retrying}
          className="gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${retrying ? "animate-spin" : ""}`} />
          {retrying ? "重试中..." : `重试${phaseLabel}`}
        </Button>
      </CardContent>
    </Card>
  )
}

const INTERVAL_LABELS: Record<string, string> = {
  "30m": "每 30 分钟",
  "1d": "每天",
  "3d": "每 3 天",
  "7d": "每 7 天",
}

const INTERVAL_OPTIONS: ScheduleInterval[] = ["30m", "1d", "3d", "7d"]

/** 定时循环状态面板 */
function SchedulePanel({ taskId, schedule, onUpdate }: {
  taskId: string
  schedule: ScheduleConfig
  onUpdate: () => void
}) {
  const [loading, setLoading] = useState(false)

  const handlePause = async () => {
    setLoading(true)
    pauseResearchSchedule(taskId).then(onUpdate).catch(console.error).finally(() => setLoading(false))
  }

  const handleResume = async () => {
    setLoading(true)
    resumeResearchSchedule(taskId).then(onUpdate).catch(console.error).finally(() => setLoading(false))
  }

  const handleDisable = async () => {
    setLoading(true)
    disableResearchSchedule(taskId).then(onUpdate).catch(console.error).finally(() => setLoading(false))
  }

  const handleChangeInterval = async (interval: ScheduleInterval) => {
    setLoading(true)
    enableResearchSchedule(taskId, interval).then(onUpdate).catch(console.error).finally(() => setLoading(false))
  }

  const formatNextRun = (isoStr?: string) => {
    if (!isoStr) return "—"
    const diff = new Date(isoStr).getTime() - Date.now()
    if (diff <= 0) return "即将执行"
    const mins = Math.floor(diff / 60000)
    if (mins < 60) return `${mins} 分钟后`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} 小时后`
    const days = Math.floor(hours / 24)
    return `${days} 天后`
  }

  return (
    <div className="mt-4 px-4 py-3 rounded-xl bg-gradient-to-r from-blue-50/60 to-indigo-50/40 border border-blue-100">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
            schedule.paused ? "bg-gray-100" : "bg-blue-100"
          }`}>
            <Repeat className={`w-4 h-4 ${schedule.paused ? "text-gray-400" : "text-blue-600"}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-900">
                定时循环 · {INTERVAL_LABELS[schedule.interval]}
              </span>
              {schedule.paused ? (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">已暂停</Badge>
              ) : (
                <Badge variant="info" className="text-[10px] px-1.5 py-0">运行中</Badge>
              )}
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="text-[11px] text-gray-500">
                已循环 {schedule.completedCycles} 次
              </span>
              {!schedule.paused && schedule.nextRunAt && (
                <span className="text-[11px] text-blue-600">
                  下次执行: {formatNextRun(schedule.nextRunAt)}
                </span>
              )}
              {schedule.lastRunAt && (
                <span className="text-[11px] text-gray-400">
                  上次: {new Date(schedule.lastRunAt).toLocaleString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* 周期切换 */}
          <div className="flex items-center gap-1 mr-2">
            {INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt}
                onClick={() => handleChangeInterval(opt)}
                disabled={loading || schedule.interval === opt}
                className={`px-2 py-1 rounded text-[11px] transition-all cursor-pointer disabled:cursor-default ${
                  schedule.interval === opt
                    ? "bg-blue-500 text-white font-medium"
                    : "bg-white/80 text-gray-500 hover:bg-white hover:text-gray-700 border border-gray-200"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          {/* 暂停/恢复 */}
          {schedule.paused ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleResume}
              disabled={loading}
              className="h-7 gap-1 text-[11px]"
            >
              <Play className="w-3 h-3" />
              恢复
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={handlePause}
              disabled={loading}
              className="h-7 gap-1 text-[11px]"
            >
              <Pause className="w-3 h-3" />
              暂停
            </Button>
          )}

          {/* 停用 */}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDisable}
            disabled={loading}
            className="h-7 gap-1 text-[11px] text-gray-400 hover:text-red-500"
          >
            <X className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </div>
  )
}
