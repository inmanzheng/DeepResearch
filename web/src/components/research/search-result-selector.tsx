import { useState, useMemo } from 'react'
import { ChevronDown, ChevronRight, Sparkles, Clock, ExternalLink } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import type { SearchResultItem } from '@/types'

interface SearchResultSelectorProps {
  items: SearchResultItem[]
  onSubmit: (selectedIds: string[]) => void
  isSubmitting?: boolean
}

/** 相关性标签 */
function RelevanceTag({ score }: { score: number }) {
  if (score >= 8) {
    return (
      <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] px-1.5 py-0 font-medium">
        高相关
      </Badge>
    )
  }
  if (score >= 5) {
    return (
      <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] px-1.5 py-0 font-medium">
        中相关
      </Badge>
    )
  }
  return (
    <Badge className="bg-red-50 text-red-600 border-red-200 text-[10px] px-1.5 py-0 font-medium">
      低相关
    </Badge>
  )
}

/** 搜索结果卡片 */
function ResultCard({
  item,
  selected,
  onToggle,
}: {
  item: SearchResultItem
  selected: boolean
  onToggle: () => void
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div
      className={`
        group relative rounded-lg border p-4 transition-all duration-200 cursor-pointer
        ${selected
          ? 'border-blue-300 bg-blue-50/50 shadow-sm ring-1 ring-blue-200'
          : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm'
        }
      `}
      onClick={onToggle}
    >
      <div className="flex items-start gap-3">
        {/* 勾选框 */}
        <div className="pt-0.5 shrink-0">
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggle()}
            onClick={(e) => e.stopPropagation()}
            className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
          />
        </div>

        <div className="flex-1 min-w-0">
          {/* 标题行 */}
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-sm font-medium text-gray-900 line-clamp-1 group-hover:text-blue-700 transition-colors">
              {item.title}
            </h4>
            <div className="flex items-center gap-1.5 shrink-0">
              <RelevanceTag score={item.relevanceScore} />
              {item.recommended && (
                <Badge className="bg-purple-50 text-purple-700 border-purple-200 text-[10px] px-1.5 py-0 font-medium">
                  <Sparkles className="w-3 h-3 mr-0.5" />
                  AI 推荐
                </Badge>
              )}
            </div>
          </div>

          {/* 摘要 */}
          <p className="mt-1 text-xs text-gray-500 line-clamp-2">{item.snippet}</p>

          {/* So What 高亮 */}
          <p className="mt-1.5 text-xs text-blue-700 bg-blue-50 rounded px-2 py-1 line-clamp-2 font-medium">
            💡 {item.soWhat}
          </p>

          {/* 元信息 */}
          <div className="flex items-center gap-3 mt-2">
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-gray-500 bg-gray-50">
              {item.sourceName}
            </Badge>
            <span className="text-[10px] text-gray-400">{item.dimension}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setExpanded(!expanded)
              }}
              className="text-[10px] text-blue-500 hover:text-blue-700 flex items-center gap-0.5 ml-auto cursor-pointer"
            >
              {expanded ? '收起' : '展开详情'}
              {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          </div>

          {/* 展开详情 */}
          {expanded && (
            <div className="mt-3 pt-3 border-t border-gray-100 space-y-2 animate-in slide-in-from-top-1">
              {item.keyFacts.length > 0 && (
                <div>
                  <span className="text-[10px] font-medium text-gray-500 uppercase tracking-wider">关键事实</span>
                  <ul className="mt-1 space-y-0.5">
                    {item.keyFacts.map((fact, i) => (
                      <li key={i} className="text-xs text-gray-600 flex items-start gap-1">
                        <span className="text-blue-400 mt-0.5">•</span>
                        {fact}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                查看原文
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function SearchResultSelector({ items, onSubmit, isSubmitting }: SearchResultSelectorProps) {
  // AI 预选：默认选中 recommended 的条目
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const recommended = items.filter((i) => i.recommended).map((i) => i.id)
    return new Set(recommended)
  })
  const [sortBy, setSortBy] = useState<'relevance' | 'source'>('relevance')
  const [filterSource, setFilterSource] = useState<string>('all')

  // 按维度分组
  const groups = useMemo(() => {
    const map = new Map<string, SearchResultItem[]>()
    for (const item of items) {
      const key = item.dimension || '通用'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(item)
    }

    // 排序
    for (const [, groupItems] of map) {
      if (sortBy === 'relevance') {
        groupItems.sort((a, b) => b.relevanceScore - a.relevanceScore)
      } else {
        groupItems.sort((a, b) => a.sourceName.localeCompare(b.sourceName))
      }
    }

    return map
  }, [items, sortBy])

  // 所有来源
  const allSources = useMemo(
    () => [...new Set(items.map((i) => i.sourceName))],
    [items]
  )

  // 筛选后的分组
  const filteredGroups = useMemo(() => {
    if (filterSource === 'all') return groups
    const filtered = new Map<string, SearchResultItem[]>()
    for (const [dim, groupItems] of groups) {
      const f = groupItems.filter((i) => i.sourceName === filterSource)
      if (f.length > 0) filtered.set(dim, f)
    }
    return filtered
  }, [groups, filterSource])

  // 折叠状态
  const [collapsedDimensions, setCollapsedDimensions] = useState<Set<string>>(new Set())

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleDimension = (dim: string) => {
    setCollapsedDimensions((prev) => {
      const next = new Set(prev)
      if (next.has(dim)) next.delete(dim)
      else next.add(dim)
      return next
    })
  }

  const selectAll = () => {
    setSelectedIds(new Set(items.map((i) => i.id)))
  }

  const deselectAll = () => {
    setSelectedIds(new Set())
  }

  // 统计
  const selectedCount = selectedIds.size
  const totalCount = items.length
  const recommendedCount = items.filter((i) => i.recommended).length
  const coveredDimensions = new Set(
    items.filter((i) => selectedIds.has(i.id)).map((i) => i.dimension)
  ).size
  const totalDimensions = new Set(items.map((i) => i.dimension)).size

  return (
    <div className="space-y-4">
      {/* AI 推荐摘要 */}
      <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-100 rounded-xl p-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-purple-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900">
              AI 推荐了 {recommendedCount} 条高价值信息
            </p>
            <p className="text-xs text-gray-500">
              基于您的调研目的，已为您预选相关性最高的内容，您可以自由调整选择
            </p>
          </div>
        </div>
      </div>

      {/* 工具栏 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="text-xs text-blue-600 hover:text-blue-800 cursor-pointer font-medium"
          >
            全选
          </button>
          <span className="text-gray-300">|</span>
          <button
            type="button"
            onClick={deselectAll}
            className="text-xs text-blue-600 hover:text-blue-800 cursor-pointer font-medium"
          >
            取消全选
          </button>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'relevance' | 'source')}
            className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white text-gray-600 cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-300"
          >
            <option value="relevance">按相关性排序</option>
            <option value="source">按来源排序</option>
          </select>
          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white text-gray-600 cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-300"
          >
            <option value="all">全部来源</option>
            {allSources.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 分组展示 */}
      <div className="space-y-3">
        {Array.from(filteredGroups.entries()).map(([dimension, groupItems]) => {
          const isCollapsed = collapsedDimensions.has(dimension)
          const groupSelectedCount = groupItems.filter((i) => selectedIds.has(i.id)).length

          return (
            <div key={dimension} className="border border-gray-200 rounded-xl overflow-hidden bg-white">
              {/* 维度头 */}
              <button
                type="button"
                onClick={() => toggleDimension(dimension)}
                className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-gray-400" />
                  )}
                  <span className="text-sm font-medium text-gray-700">{dimension}</span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-gray-500">
                    {groupItems.length} 条
                  </Badge>
                </div>
                <Badge
                  className={`text-[10px] px-1.5 py-0 ${
                    groupSelectedCount > 0
                      ? 'bg-blue-100 text-blue-700 border-blue-200'
                      : 'bg-gray-100 text-gray-500 border-gray-200'
                  }`}
                >
                  已选 {groupSelectedCount}
                </Badge>
              </button>

              {/* 内容列表 */}
              {!isCollapsed && (
                <div className="p-3 space-y-2">
                  {groupItems.map((item) => (
                    <ResultCard
                      key={item.id}
                      item={item}
                      selected={selectedIds.has(item.id)}
                      onToggle={() => toggleItem(item.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* 底部固定操作栏 */}
      <div className="sticky bottom-0 bg-white/95 backdrop-blur-sm border-t border-gray-200 -mx-6 px-6 py-4 mt-6 flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-sm text-gray-700">
            已选 <span className="font-semibold text-blue-600">{selectedCount}</span> / {totalCount} 条
            <span className="text-gray-400 ml-2">
              （覆盖 {coveredDimensions} / {totalDimensions} 个维度）
            </span>
          </span>
          {selectedCount > 0 && selectedCount < 3 && (
            <span className="text-[10px] text-amber-600 mt-0.5">
              💡 建议至少选择 3 条不同维度的信息以获得更全面的研究报告
            </span>
          )}
          {selectedCount === 0 && (
            <span className="text-[10px] text-gray-400 mt-0.5">
              请至少选择一条搜索结果开始深入研究
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-xs text-gray-400">
            <Clock className="w-3 h-3" />
            <span>预计 {Math.max(1, Math.ceil(selectedCount * 0.8))} 分钟</span>
          </div>
          <button
            type="button"
            onClick={() => onSubmit(Array.from(selectedIds))}
            disabled={selectedCount === 0 || isSubmitting}
            className={`
              px-5 py-2.5 rounded-lg text-sm font-medium transition-all duration-200
              ${selectedCount > 0 && !isSubmitting
                ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-md hover:shadow-lg cursor-pointer active:scale-95'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }
            `}
          >
            {isSubmitting ? '提交中...' : '开始深入研究'}
          </button>
        </div>
      </div>
    </div>
  )
}
