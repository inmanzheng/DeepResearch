/**
 * StrategyPanel — 搜索策略配置面板（右侧边栏）
 *
 * 四个折叠区域：
 * 1. 角色定位
 * 2. 搜索维度
 * 3. 搜索渠道
 * 4. RSS 源
 */

import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  Check,
  X,
  Plus,
  Trash2,
  User,
  Layers,
  Radio,
  Rss,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { SearchStrategy, SearchSource, RssFeed } from '@/types'

interface StrategyPanelProps {
  strategy: SearchStrategy
  onUpdate: (updates: Partial<SearchStrategy>) => void
}

/** 搜索渠道显示名 */
const SOURCE_LABELS: Record<string, { name: string; emoji: string }> = {
  google_news: { name: 'Google News', emoji: '🌍' },
  hackernews: { name: 'Hacker News', emoji: '🟠' },
  producthunt: { name: 'Product Hunt', emoji: '🚀' },
  techcrunch: { name: 'TechCrunch', emoji: '💻' },
  '36kr': { name: '36氪', emoji: '📊' },
  zhihu: { name: '知乎', emoji: '💬' },
  github: { name: 'GitHub', emoji: '🐙' },
  reddit: { name: 'Reddit', emoji: '🔴' },
  arxiv: { name: 'arXiv', emoji: '📄' },
  twitter: { name: 'Twitter/X', emoji: '𝕏' },
  bloomberg: { name: 'Bloomberg', emoji: '💹' },
  bbc: { name: 'BBC', emoji: '📺' },
  weibo: { name: '微博', emoji: '🔵' },
  bilibili: { name: 'B站', emoji: '📹' },
  xiaohongshu: { name: '小红书', emoji: '📕' },
  wikipedia: { name: 'Wikipedia', emoji: '📖' },
  web_search: { name: 'Web 搜索', emoji: '🔎' },
}

const ALL_SOURCES: SearchSource[] = [
  'google_news', 'hackernews', 'producthunt', 'techcrunch', '36kr',
  'zhihu', 'github', 'reddit', 'arxiv', 'twitter', 'bloomberg',
  'bbc', 'weibo', 'bilibili', 'xiaohongshu', 'wikipedia', 'web_search',
]

/** 折叠区块 */
function Section({
  icon: Icon,
  title,
  count,
  children,
  defaultOpen = true,
}: {
  icon: React.ElementType
  title: string
  count?: number
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-gray-100 last:border-b-0">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 w-full py-2.5 px-3 hover:bg-gray-50 transition-colors cursor-pointer"
      >
        {open ? <ChevronDown className="w-3.5 h-3.5 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400" />}
        <Icon className="w-3.5 h-3.5 text-blue-500" />
        <span className="text-xs font-medium text-gray-700 flex-1 text-left">{title}</span>
        {count !== undefined && (
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-gray-400">{count}</Badge>
        )}
      </button>
      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  )
}

export function StrategyPanel({ strategy, onUpdate }: StrategyPanelProps) {
  const [editingRole, setEditingRole] = useState(false)
  const [roleDesc, setRoleDesc] = useState(strategy.roleDescription)
  const [roleName, setRoleName] = useState(strategy.roleName)
  const [newRssName, setNewRssName] = useState('')
  const [newRssUrl, setNewRssUrl] = useState('')

  const handleSaveRole = () => {
    onUpdate({ roleName, roleDescription: roleDesc })
    setEditingRole(false)
  }

  const toggleSource = (source: SearchSource) => {
    const current = new Set(strategy.enabledSources)
    if (current.has(source)) {
      current.delete(source)
    } else {
      current.add(source)
    }
    onUpdate({ enabledSources: Array.from(current) })
  }

  const addRssFeed = () => {
    if (!newRssName || !newRssUrl) return
    const newFeed: RssFeed = { name: newRssName, url: newRssUrl, category: 'custom' }
    onUpdate({ rssFeeds: [...strategy.rssFeeds, newFeed] })
    setNewRssName('')
    setNewRssUrl('')
  }

  const removeRssFeed = (index: number) => {
    const updated = strategy.rssFeeds.filter((_, i) => i !== index)
    onUpdate({ rssFeeds: updated })
  }

  return (
    <ScrollArea className="h-full">
      <div className="divide-y divide-gray-100">
        {/* 1. 角色定位 */}
        <Section icon={User} title="角色定位" defaultOpen={true}>
          {editingRole ? (
            <div className="space-y-2">
              <Input
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="角色名称"
                className="h-7 text-xs"
              />
              <Textarea
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                placeholder="角色定位描述..."
                className="text-xs min-h-[80px] resize-none"
              />
              <div className="flex gap-1.5">
                <Button size="sm" onClick={handleSaveRole} className="h-6 text-xs px-2">
                  <Check className="w-3 h-3 mr-1" /> 保存
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditingRole(false)} className="h-6 text-xs px-2">
                  <X className="w-3 h-3 mr-1" /> 取消
                </Button>
              </div>
            </div>
          ) : (
            <div className="group relative">
              <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] mb-1.5">
                {strategy.roleName}
              </Badge>
              <p className="text-xs text-gray-500 leading-relaxed line-clamp-3">
                {strategy.roleDescription}
              </p>
              <button
                onClick={() => setEditingRole(true)}
                className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-gray-100 cursor-pointer"
              >
                <Edit3 className="w-3 h-3 text-gray-400" />
              </button>
            </div>
          )}
        </Section>

        {/* 2. 搜索维度 */}
        <Section icon={Layers} title="搜索维度" count={strategy.dimensions.length}>
          <div className="space-y-2">
            {strategy.dimensions.map((dim, i) => (
              <div key={i} className="rounded-md bg-gray-50 p-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-700">{dim.name}</span>
                  <Badge variant="outline" className="text-[10px] px-1 py-0 text-gray-400">
                    {dim.queries.length} 词
                  </Badge>
                </div>
                <p className="text-[10px] text-gray-400 mt-0.5 line-clamp-1">{dim.description}</p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {dim.queries.slice(0, 3).map((q, j) => (
                    <Badge key={j} variant="outline" className="text-[9px] px-1 py-0 text-gray-500 bg-white">
                      {q.keyword.length > 20 ? q.keyword.slice(0, 20) + '...' : q.keyword}
                    </Badge>
                  ))}
                  {dim.queries.length > 3 && (
                    <Badge variant="outline" className="text-[9px] px-1 py-0 text-gray-400">
                      +{dim.queries.length - 3}
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* 3. 搜索渠道 */}
        <Section icon={Radio} title="搜索渠道" count={strategy.enabledSources.length} defaultOpen={false}>
          <div className="grid grid-cols-2 gap-1.5">
            {ALL_SOURCES.map((source) => {
              const label = SOURCE_LABELS[source] || { name: source, emoji: '🔍' }
              const enabled = strategy.enabledSources.includes(source)
              return (
                <div
                  key={source}
                  className={`flex items-center gap-1.5 rounded-md p-1.5 text-xs cursor-pointer transition-colors ${
                    enabled ? 'bg-blue-50 border border-blue-200' : 'bg-gray-50 border border-transparent hover:border-gray-200'
                  }`}
                  onClick={() => toggleSource(source)}
                >
                  <span className="text-sm shrink-0">{label.emoji}</span>
                  <span className={`flex-1 truncate ${enabled ? 'text-blue-700' : 'text-gray-500'}`}>
                    {label.name}
                  </span>
                  <Switch
                    checked={enabled}
                    onCheckedChange={() => toggleSource(source)}
                    className="scale-[0.6] origin-right"
                  />
                </div>
              )
            })}
          </div>
        </Section>

        {/* 4. RSS 源 */}
        <Section icon={Rss} title="RSS 订阅" count={strategy.rssFeeds.length} defaultOpen={false}>
          <div className="space-y-1.5">
            {strategy.rssFeeds.map((feed, i) => (
              <div key={i} className="flex items-center gap-1.5 group">
                <Badge variant="outline" className="text-[10px] px-1 py-0 text-gray-500 shrink-0">
                  {feed.category}
                </Badge>
                <span className="text-xs text-gray-700 flex-1 truncate">{feed.name}</span>
                <button
                  onClick={() => removeRssFeed(i)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-300 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            <div className="flex gap-1.5 mt-2">
              <Input
                value={newRssName}
                onChange={(e) => setNewRssName(e.target.value)}
                placeholder="名称"
                className="h-6 text-[10px] flex-[1]"
              />
              <Input
                value={newRssUrl}
                onChange={(e) => setNewRssUrl(e.target.value)}
                placeholder="RSS URL"
                className="h-6 text-[10px] flex-[2]"
              />
              <Button size="sm" onClick={addRssFeed} disabled={!newRssName || !newRssUrl} className="h-6 text-[10px] px-2">
                <Plus className="w-3 h-3" />
              </Button>
            </div>
          </div>
        </Section>

        {/* 筛选配置 */}
        <div className="px-3 py-2.5">
          <div className="flex items-center gap-2 text-[10px] text-gray-400">
            <span>最低相关性: {strategy.filterConfig.minRelevanceScore}</span>
            <span>·</span>
            <span>最低创新性: {strategy.filterConfig.minInnovationScore}</span>
          </div>
          <div className="text-[10px] text-gray-300 mt-1">
            更新于 {new Date(strategy.updatedAt).toLocaleString('zh-CN')}
          </div>
        </div>
      </div>
    </ScrollArea>
  )
}
