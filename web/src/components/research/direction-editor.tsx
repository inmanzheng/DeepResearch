/**
 * DirectionEditor — 搜索方向编辑器
 *
 * 展示 AI 生成的搜索维度和关键词，允许用户：
 * 1. 添加/删除维度
 * 2. 编辑维度名称和描述
 * 3. 添加/删除/编辑关键词
 * 4. 修改每个关键词的搜索平台
 * 5. 全局选择启用的搜索平台
 * 6. 添加额外说明，让 AI 重新调整
 */

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Send,
  Sparkles,
  Globe,
  Edit3,
  GripVertical,
  Check,
  X,
  MessageSquare,
  Settings2,
} from "lucide-react"
import type { SearchDimension, SearchQuery, SearchSource, SourceMeta } from "@/types"

/** 搜索平台显示名称映射 */
const SOURCE_LABELS: Record<string, { name: string; emoji: string }> = {
  google_news: { name: "Google News", emoji: "🌍" },
  hackernews: { name: "Hacker News", emoji: "🟠" },
  arxiv: { name: "arXiv", emoji: "📄" },
  wikipedia: { name: "Wikipedia", emoji: "📖" },
  bloomberg: { name: "Bloomberg", emoji: "💹" },
  bbc: { name: "BBC", emoji: "📺" },
  reddit: { name: "Reddit", emoji: "🔴" },
  twitter: { name: "Twitter/X", emoji: "𝕏" },
  zhihu: { name: "知乎", emoji: "💬" },
  weibo: { name: "微博", emoji: "🔵" },
  bilibili: { name: "B站", emoji: "📹" },
  xiaohongshu: { name: "小红书", emoji: "📕" },
  producthunt: { name: "Product Hunt", emoji: "🚀" },
  techcrunch: { name: "TechCrunch", emoji: "📰" },
  "36kr": { name: "36氪", emoji: "📊" },
  github: { name: "GitHub", emoji: "🐙" },
  web_search: { name: "通用搜索", emoji: "🔍" },
}

const ALL_SOURCES: SearchSource[] = [
  "google_news", "hackernews", "arxiv", "wikipedia", "bloomberg", "bbc",
  "reddit", "twitter", "zhihu", "weibo", "bilibili", "xiaohongshu",
  "producthunt", "techcrunch", "36kr", "github", "web_search",
]

interface DirectionEditorProps {
  dimensions: SearchDimension[]
  onConfirm: (dimensions: SearchDimension[], userNotes?: string, customSources?: SearchSource[]) => void
  isSubmitting: boolean
  availableSources?: SourceMeta[]
}

export function DirectionEditor({
  dimensions: initialDimensions,
  onConfirm,
  isSubmitting,
  availableSources,
}: DirectionEditorProps) {
  const [dimensions, setDimensions] = useState<SearchDimension[]>(initialDimensions)
  const [expandedDims, setExpandedDims] = useState<Set<number>>(new Set([0]))
  const [userNotes, setUserNotes] = useState("")
  const [showNotes, setShowNotes] = useState(false)
  const [showSourceConfig, setShowSourceConfig] = useState(false)
  const [enabledSources, setEnabledSources] = useState<Set<SearchSource>>(new Set(ALL_SOURCES))
  const [editingQuery, setEditingQuery] = useState<{ dimIdx: number; queryIdx: number } | null>(null)
  const [editingDim, setEditingDim] = useState<number | null>(null)

  useEffect(() => {
    setDimensions(initialDimensions)
    // 默认展开前 2 个维度
    setExpandedDims(new Set(initialDimensions.slice(0, 2).map((_, i) => i)))
  }, [initialDimensions])

  // 统计
  const totalQueries = dimensions.flatMap(d => d.queries).length
  const usedSources = new Set(dimensions.flatMap(d => d.queries.map(q => q.source)))

  // 维度操作
  const toggleDim = (idx: number) => {
    setExpandedDims(prev => {
      const next = new Set(prev)
      next.has(idx) ? next.delete(idx) : next.add(idx)
      return next
    })
  }

  const removeDimension = (idx: number) => {
    setDimensions(prev => prev.filter((_, i) => i !== idx))
    setExpandedDims(prev => {
      const next = new Set<number>()
      prev.forEach(i => { if (i < idx) next.add(i); else if (i > idx) next.add(i - 1) })
      return next
    })
  }

  const addDimension = () => {
    const newIdx = dimensions.length
    setDimensions(prev => [...prev, {
      name: "新维度",
      description: "描述这个搜索维度的目的",
      queries: [{ keyword: "", source: "web_search" as SearchSource, lang: "zh", dimension: "新维度" }]
    }])
    setExpandedDims(prev => new Set([...prev, newIdx]))
    setEditingDim(newIdx)
  }

  const updateDimensionName = (idx: number, name: string) => {
    setDimensions(prev => prev.map((d, i) => i === idx ? {
      ...d,
      name,
      queries: d.queries.map(q => ({ ...q, dimension: name }))
    } : d))
  }

  const updateDimensionDesc = (idx: number, description: string) => {
    setDimensions(prev => prev.map((d, i) => i === idx ? { ...d, description } : d))
  }

  // 关键词操作
  const addQuery = (dimIdx: number) => {
    setDimensions(prev => prev.map((d, i) => i === dimIdx ? {
      ...d,
      queries: [...d.queries, { keyword: "", source: "web_search" as SearchSource, lang: "zh", dimension: d.name }]
    } : d))
    const newQueryIdx = dimensions[dimIdx].queries.length
    setEditingQuery({ dimIdx, queryIdx: newQueryIdx })
  }

  const removeQuery = (dimIdx: number, queryIdx: number) => {
    setDimensions(prev => prev.map((d, i) => i === dimIdx ? {
      ...d,
      queries: d.queries.filter((_, qi) => qi !== queryIdx)
    } : d))
    if (editingQuery?.dimIdx === dimIdx && editingQuery?.queryIdx === queryIdx) {
      setEditingQuery(null)
    }
  }

  const updateQueryKeyword = (dimIdx: number, queryIdx: number, keyword: string) => {
    setDimensions(prev => prev.map((d, di) => di === dimIdx ? {
      ...d,
      queries: d.queries.map((q, qi) => qi === queryIdx ? { ...q, keyword } : q)
    } : d))
  }

  const updateQuerySource = (dimIdx: number, queryIdx: number, source: SearchSource) => {
    setDimensions(prev => prev.map((d, di) => di === dimIdx ? {
      ...d,
      queries: d.queries.map((q, qi) => qi === queryIdx ? { ...q, source } : q)
    } : d))
  }

  // 全局搜索平台切换
  const toggleSource = (source: SearchSource) => {
    setEnabledSources(prev => {
      const next = new Set(prev)
      next.has(source) ? next.delete(source) : next.add(source)
      return next
    })
  }

  const handleConfirm = () => {
    // 过滤掉空关键词
    const cleanDimensions = dimensions
      .map(d => ({
        ...d,
        queries: d.queries.filter(q => q.keyword.trim())
      }))
      .filter(d => d.queries.length > 0)

    const customSources = enabledSources.size < ALL_SOURCES.length
      ? Array.from(enabledSources)
      : undefined

    onConfirm(cleanDimensions, userNotes.trim() || undefined, customSources)
  }

  return (
    <div className="space-y-4">
      {/* 头部统计 */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            AI 已生成搜索方向
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            你可以编辑维度和关键词，或添加反馈让 AI 重新调整
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <span>{dimensions.length} 个维度</span>
          <span className="text-gray-300">·</span>
          <span>{totalQueries} 个搜索词</span>
          <span className="text-gray-300">·</span>
          <span>{usedSources.size} 个平台</span>
        </div>
      </div>

      {/* 搜索平台配置 */}
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSourceConfig(!showSourceConfig)}
          className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">搜索平台配置</span>
            <Badge variant="muted" className="text-[10px]">
              {enabledSources.size}/{ALL_SOURCES.length} 启用
            </Badge>
          </div>
          {showSourceConfig ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
        </button>

        {showSourceConfig && (
          <div className="px-4 pb-4 border-t border-gray-100">
            <p className="text-xs text-gray-500 mt-3 mb-3">
              选择要启用的搜索平台，取消选择的平台将不会被搜索
            </p>
            <div className="flex flex-wrap gap-2">
              {ALL_SOURCES.map(source => {
                const meta = SOURCE_LABELS[source]
                const isEnabled = enabledSources.has(source)
                const info = availableSources?.find(s => s.id === source)
                return (
                  <button
                    key={source}
                    type="button"
                    onClick={() => toggleSource(source)}
                    title={info?.bestFor || meta?.name}
                    className={`
                      flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs transition-all cursor-pointer
                      ${isEnabled
                        ? "border-blue-300 bg-blue-50 text-blue-700"
                        : "border-gray-200 bg-gray-50 text-gray-400 line-through"
                      }
                    `}
                  >
                    <span>{meta?.emoji}</span>
                    <span>{meta?.name || source}</span>
                    {isEnabled && <Check className="w-3 h-3" />}
                  </button>
                )
              })}
            </div>
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={() => setEnabledSources(new Set(ALL_SOURCES))}
                className="text-xs text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                全选
              </button>
              <button
                type="button"
                onClick={() => setEnabledSources(new Set())}
                className="text-xs text-gray-500 hover:text-gray-700 cursor-pointer"
              >
                全不选
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 维度列表 */}
      <div className="space-y-3">
        {dimensions.map((dim, dimIdx) => {
          const isExpanded = expandedDims.has(dimIdx)
          const isEditingName = editingDim === dimIdx

          return (
            <div
              key={dimIdx}
              className="rounded-xl border border-gray-200 bg-white overflow-hidden transition-all"
            >
              {/* 维度头部 */}
              <div className="flex items-center gap-2 px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleDim(dimIdx)}
                  className="shrink-0 cursor-pointer"
                >
                  {isExpanded
                    ? <ChevronDown className="w-4 h-4 text-gray-400" />
                    : <ChevronRight className="w-4 h-4 text-gray-400" />
                  }
                </button>

                <GripVertical className="w-3.5 h-3.5 text-gray-300 shrink-0" />

                {isEditingName ? (
                  <div className="flex-1 flex items-center gap-2">
                    <Input
                      value={dim.name}
                      onChange={(e) => updateDimensionName(dimIdx, e.target.value)}
                      className="h-7 text-sm"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setEditingDim(null)}
                      className="text-green-600 hover:text-green-700 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-gray-900 truncate">{dim.name}</span>
                    <button
                      type="button"
                      onClick={() => setEditingDim(dimIdx)}
                      className="text-gray-400 hover:text-gray-600 cursor-pointer opacity-0 group-hover:opacity-100"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <Badge variant="muted" className="text-[10px] shrink-0">
                  {dim.queries.length} 词
                </Badge>

                <button
                  type="button"
                  onClick={() => removeDimension(dimIdx)}
                  className="text-gray-400 hover:text-red-500 transition-colors cursor-pointer shrink-0"
                  title="删除维度"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 维度展开内容 */}
              {isExpanded && (
                <div className="px-4 pb-4 border-t border-gray-100">
                  {/* 描述 */}
                  <div className="mt-3 mb-3">
                    <Input
                      value={dim.description}
                      onChange={(e) => updateDimensionDesc(dimIdx, e.target.value)}
                      placeholder="维度描述..."
                      className="text-xs h-7 text-gray-500"
                    />
                  </div>

                  {/* 关键词列表 */}
                  <div className="space-y-2">
                    {dim.queries.map((query, queryIdx) => {
                      const isEditing = editingQuery?.dimIdx === dimIdx && editingQuery?.queryIdx === queryIdx

                      return (
                        <div
                          key={queryIdx}
                          className="flex items-center gap-2 group"
                        >
                          <Globe className="w-3.5 h-3.5 text-gray-300 shrink-0" />

                          {isEditing ? (
                            <>
                              <Input
                                value={query.keyword}
                                onChange={(e) => updateQueryKeyword(dimIdx, queryIdx, e.target.value)}
                                className="flex-1 h-7 text-xs"
                                placeholder="搜索关键词..."
                                autoFocus
                              />
                              <select
                                value={query.source}
                                onChange={(e) => updateQuerySource(dimIdx, queryIdx, e.target.value as SearchSource)}
                                className="h-7 text-xs border border-gray-200 rounded-md px-2 bg-white text-gray-600 cursor-pointer"
                              >
                                {ALL_SOURCES.filter(s => enabledSources.has(s)).map(s => (
                                  <option key={s} value={s}>
                                    {SOURCE_LABELS[s]?.emoji} {SOURCE_LABELS[s]?.name || s}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingQuery(null)}
                                className="text-green-600 hover:text-green-700 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <span
                                className="flex-1 text-xs text-gray-700 cursor-pointer hover:text-gray-900 truncate"
                                onClick={() => setEditingQuery({ dimIdx, queryIdx })}
                              >
                                {query.keyword || <span className="text-gray-400 italic">点击编辑关键词</span>}
                              </span>
                              <Badge
                                variant="muted"
                                className="text-[10px] px-1.5 shrink-0 cursor-pointer hover:bg-gray-200"
                                onClick={() => setEditingQuery({ dimIdx, queryIdx })}
                              >
                                {SOURCE_LABELS[query.source]?.emoji} {SOURCE_LABELS[query.source]?.name || query.source}
                              </Badge>
                              {query.lang && query.lang !== "zh" && (
                                <Badge variant="muted" className="text-[9px] px-1 shrink-0">
                                  {query.lang}
                                </Badge>
                              )}
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => removeQuery(dimIdx, queryIdx)}
                            className="text-gray-300 hover:text-red-400 transition-colors cursor-pointer shrink-0 opacity-0 group-hover:opacity-100"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )
                    })}
                  </div>

                  {/* 添加关键词 */}
                  <button
                    type="button"
                    onClick={() => addQuery(dimIdx)}
                    className="mt-2 flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    添加搜索词
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* 添加维度 */}
      <button
        type="button"
        onClick={addDimension}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-gray-200 text-sm text-gray-500 hover:border-blue-300 hover:text-blue-600 transition-all cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        添加搜索维度
      </button>

      {/* 用户反馈区 */}
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowNotes(!showNotes)}
          className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">给 AI 反馈</span>
            <span className="text-xs text-gray-400">可选</span>
          </div>
          {showNotes ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
        </button>

        {showNotes && (
          <div className="px-4 pb-4 border-t border-gray-100">
            <p className="text-xs text-gray-500 mt-3 mb-2">
              描述你的调整意图，AI 会根据反馈重新优化搜索词和平台选择
            </p>
            <Textarea
              value={userNotes}
              onChange={(e) => setUserNotes(e.target.value)}
              placeholder="例如：多关注东南亚市场的支付方案，减少欧美市场的搜索；重点看小红书和知乎上的用户评价..."
              rows={3}
              className="text-xs"
            />
          </div>
        )}
      </div>

      {/* 确认按钮 */}
      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-1.5 text-xs text-gray-500">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>
            {userNotes.trim()
              ? "AI 将根据你的反馈重新调整搜索词"
              : "确认后将立即开始搜索"
            }
          </span>
        </div>
        <Button
          onClick={handleConfirm}
          loading={isSubmitting}
          disabled={isSubmitting || dimensions.length === 0}
          className="gap-2"
        >
          <Send className="w-4 h-4" />
          {userNotes.trim() ? "AI 调整并搜索" : "确认并开始搜索"}
        </Button>
      </div>
    </div>
  )
}
