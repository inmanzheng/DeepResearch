/**
 * Feed 首页 — 创新情报信息流
 *
 * 左右分栏布局：
 * - 左侧 70%：信息流卡片列表 + 工具栏
 * - 右侧 30%：策略配置面板
 * - 顶部：策略概览条 + 操作按钮
 */

import { useState, useCallback, useEffect } from 'react'
import {
  Sparkles,
  Download,
  Search,
  Loader2,
  Inbox,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { FeedCard } from '@/components/feed/feed-card'
import { FeedToolbar } from '@/components/feed/feed-toolbar'
import { StrategyPanel } from '@/components/feed/strategy-panel'
import { PromptImportPanel } from '@/components/feed/prompt-import-panel'
import {
  useStrategy,
  useFeedItems,
  useFeedStats,
  useFeedFilters,
  generateSearchPrompt,
  importFeedResults,
  markFeedItem as apiMarkFeedItem,
  fetchDeepDives,
} from '@/hooks/use-feed'
import type { UserMark, SearchStrategy } from '@/types'

/** feedItemId → 最新的 deep-dive 信息 */
interface DiveInfo {
  diveId: string
  status: string
}

export default function FeedPage() {
  // 数据
  const { strategy, loading: strategyLoading, update: updateStrategy } = useStrategy()
  const { data: feedData, loading: feedLoading, reload: reloadFeed, params, updateParams } = useFeedItems()
  const { stats, reload: reloadStats } = useFeedStats()
  const filters = useFeedFilters()

  // 已有的 deep-dive 索引（feedItemId → DiveInfo）
  const [diveMap, setDiveMap] = useState<Record<string, DiveInfo>>({})

  // 加载 deep-dive 索引，建立 feedItemId → diveId 映射
  useEffect(() => {
    fetchDeepDives()
      .then((dives: any[]) => {
        const map: Record<string, DiveInfo> = {}
        // 按创建时间倒序，取每个 feedItemId 的最新一条
        for (const dive of dives) {
          if (!map[dive.feedItemId] || dive.status === 'completed') {
            map[dive.feedItemId] = { diveId: dive.id, status: dive.status }
          }
        }
        setDiveMap(map)
      })
      .catch(() => {})
  }, [])

  // UI 状态
  const [sidePanelOpen, setSidePanelOpen] = useState(true)
  const [searchPromptOpen, setSearchPromptOpen] = useState(false)
  const [searchPrompt, setSearchPrompt] = useState<string | null>(null)
  const [promptLoading, setPromptLoading] = useState(false)
  const [importLoading, setImportLoading] = useState(false)

  // 标记
  const handleMark = useCallback(async (id: string, mark: UserMark) => {
    await apiMarkFeedItem(id, mark)
    reloadFeed()
    reloadStats()
  }, [reloadFeed, reloadStats])

  // 生成搜索 Prompt
  const handleGenerateSearchPrompt = useCallback(async () => {
    setPromptLoading(true)
    const result = await generateSearchPrompt()
    setSearchPrompt(result.prompt)
    setPromptLoading(false)
    setSearchPromptOpen(true)
  }, [])

  // 导入搜索结果
  const handleImportSearch = useCallback(async (text: string) => {
    setImportLoading(true)
    await importFeedResults(text)
    setImportLoading(false)
    reloadFeed()
    reloadStats()
  }, [reloadFeed, reloadStats])

  // 更新策略
  const handleUpdateStrategy = useCallback(async (updates: Partial<SearchStrategy>) => {
    await updateStrategy(updates)
  }, [updateStrategy])

  const items = feedData?.items || []
  const total = feedData?.total || 0

  return (
    <div className="h-[calc(100vh-48px)] flex flex-col">
      {/* 策略概览条 */}
      <div className="shrink-0 border-b border-gray-200 bg-gradient-to-r from-slate-50 via-blue-50/30 to-indigo-50/20">
        <div className="flex items-center gap-3 px-4 py-2.5">
          {/* 策略摘要 */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {strategy && (
              <>
                <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-xs shrink-0">
                  {strategy.roleName}
                </Badge>
                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <span>{strategy.dimensions.length} 维度</span>
                  <span className="text-gray-300">·</span>
                  <span>{strategy.dimensions.flatMap((d) => d.queries).length} 关键词</span>
                  <span className="text-gray-300">·</span>
                  <span>{strategy.enabledSources.length} 渠道</span>
                </div>
                {stats?.lastImportAt && (
                  <span className="text-[10px] text-gray-400 ml-auto shrink-0">
                    上次搜索: {new Date(stats.lastImportAt).toLocaleString('zh-CN')}
                  </span>
                )}
              </>
            )}
          </div>

          {/* 操作按钮 */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              onClick={handleGenerateSearchPrompt}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 gap-1"
            >
              <Search className="w-3 h-3" /> 生成搜索 Prompt
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSearchPromptOpen(true)}
              className="h-7 text-xs gap-1"
            >
              <Download className="w-3 h-3" /> 导入结果
            </Button>
            <button
              onClick={() => setSidePanelOpen(!sidePanelOpen)}
              className="p-1.5 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              {sidePanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 统计条 */}
        {stats && stats.totalItems > 0 && (
          <div className="flex items-center gap-4 px-4 pb-2 text-[10px]">
            <span className="text-gray-500">
              <span className="font-medium text-gray-700">{stats.totalItems}</span> 条情报
            </span>
            <span className="text-blue-500">
              <Sparkles className="w-2.5 h-2.5 inline mr-0.5" />
              <span className="font-medium">{stats.highValueCount}</span> 高价值
            </span>
            <span className="text-green-500">
              ✅ <span className="font-medium">{stats.valuableCount}</span> 有价值
            </span>
            <span className="text-gray-400">
              ❌ <span className="font-medium">{stats.irrelevantCount}</span> 无关
            </span>
            <span className="text-gray-400">
              <span className="font-medium">{stats.batchCount}</span> 批次
            </span>
          </div>
        )}
      </div>

      {/* 主内容区 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧信息流 */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* 工具栏 */}
          <div className="shrink-0 border-b border-gray-100 px-3">
            <FeedToolbar
              params={params}
              onParamsChange={updateParams}
              dimensions={filters.dimensions}
              sources={filters.sources}
              totalResults={total}
            />
          </div>

          {/* 卡片列表 */}
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-2">
              {feedLoading ? (
                <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                  <Loader2 className="w-6 h-6 animate-spin mb-2" />
                  <span className="text-sm">加载中...</span>
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center mb-4">
                    <Inbox className="w-8 h-8 text-blue-400" />
                  </div>
                  <h3 className="text-sm font-medium text-gray-700 mb-1">还没有情报数据</h3>
                  <p className="text-xs text-gray-400 mb-4 text-center max-w-xs">
                    点击「生成搜索 Prompt」，复制到 CodeBuddy 执行搜索，然后导入结果
                  </p>
                  <Button
                    size="sm"
                    onClick={handleGenerateSearchPrompt}
                    className="h-8 text-xs bg-blue-600 hover:bg-blue-700 gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> 开始第一次搜索
                  </Button>
                </div>
              ) : (
                items.map((item) => (
                  <FeedCard
                    key={item.id}
                    item={item}
                    onMark={(mark) => handleMark(item.id, mark)}
                    existingDive={diveMap[item.id]}
                  />
                ))
              )}
            </div>
          </ScrollArea>
        </div>

        {/* 右侧策略面板 */}
        {sidePanelOpen && (
          <div className="w-[300px] shrink-0 border-l border-gray-200 bg-white">
            {strategy && !strategyLoading ? (
              <StrategyPanel strategy={strategy} onUpdate={handleUpdateStrategy} />
            ) : (
              <div className="flex items-center justify-center h-full text-gray-400">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* 搜索 Prompt 弹窗 */}
      <PromptImportPanel
        open={searchPromptOpen}
        onOpenChange={setSearchPromptOpen}
        title="搜索执行"
        description="复制 Prompt 到 CodeBuddy 执行搜索，然后将结果粘贴回来导入"
        prompt={searchPrompt}
        promptLoading={promptLoading}
        onImport={handleImportSearch}
        importLoading={importLoading}
      />

    </div>
  )
}
