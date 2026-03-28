/**
 * FeedDeepDivePage — 深入研究报告查看页
 *
 * 通过 iframe 嵌入后端返回的 HTML 报告
 * 支持全屏查看、刷新等操作
 */

import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  RefreshCw,
  Maximize2,
  ExternalLink,
  Loader2,
  FileWarning,
  Clock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { fetchDeepDiveDetail, fetchDeepDives, getDeepDiveReportUrl } from '@/hooks/use-feed'

export default function FeedDeepDivePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setError(null)
    fetchDeepDiveDetail(id)
      .then((data) => {
        setDetail(data)
        setLoading(false)
      })
      .catch(async (err) => {
        // 获取失败 — 可能是 pending dive（无 metadata）
        // 尝试从索引中查找同一 feedItem 的 completed dive
        try {
          const dives = await fetchDeepDives()
          // 找到当前 dive 在索引中的记录
          const currentEntry = dives.find((d: any) => d.id === id)
          if (currentEntry) {
            // 查找同一 feedItem 的 completed dive
            const completedDive = dives.find(
              (d: any) => d.feedItemId === currentEntry.feedItemId && d.status === 'completed' && d.id !== id
            )
            if (completedDive) {
              // 自动重定向到已完成的报告
              navigate(`/feed/deep-dive/${completedDive.id}`, { replace: true })
              return
            }
            // 没有 completed 的，说明是真正的 pending 状态
            setDetail({
              metadata: {
                status: currentEntry.status,
                feedItemTitle: currentEntry.feedItemTitle,
              },
              hasReport: false,
            })
            setLoading(false)
            return
          }
        } catch {
          // 索引也读不到，显示原始错误
        }
        setError(err.message)
        setLoading(false)
      })
  }, [id, refreshKey, navigate])

  const reportUrl = id ? getDeepDiveReportUrl(id) : ''

  // 在新标签页打开报告
  const handleOpenExternal = () => {
    window.open(reportUrl, '_blank')
  }

  // 刷新
  const handleRefresh = () => {
    setRefreshKey((k) => k + 1)
  }

  if (loading) {
    return (
      <div className="h-[calc(100vh-48px)] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mx-auto mb-3" />
          <p className="text-sm text-gray-500">加载深入研究报告...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="h-[calc(100vh-48px)] flex items-center justify-center">
        <div className="text-center max-w-md">
          <FileWarning className="w-12 h-12 text-amber-400 mx-auto mb-3" />
          <h3 className="text-sm font-medium text-gray-700 mb-2">无法加载报告</h3>
          <p className="text-xs text-gray-400 mb-4">{error}</p>
          <div className="flex items-center gap-2 justify-center">
            <Button size="sm" variant="outline" onClick={() => navigate('/')}>
              <ArrowLeft className="w-3.5 h-3.5 mr-1" /> 返回首页
            </Button>
            <Button size="sm" onClick={handleRefresh}>
              <RefreshCw className="w-3.5 h-3.5 mr-1" /> 重试
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const isPending = detail?.metadata?.status === 'pending' || (!detail?.hasReport && !detail?.metadata)

  if (isPending) {
    return (
      <div className="h-[calc(100vh-48px)] flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center mx-auto mb-4">
            <Clock className="w-8 h-8 text-blue-500" />
          </div>
          <h3 className="text-sm font-medium text-gray-700 mb-2">
            报告尚未生成
          </h3>
          <p className="text-xs text-gray-400 mb-1">
            {detail?.metadata?.feedItemTitle || '正在等待 CodeBuddy 执行深入研究...'}
          </p>
          <p className="text-xs text-gray-400 mb-4">
            请将 Prompt 粘贴到 CodeBuddy 聊天框，完成后点击刷新
          </p>
          <div className="flex items-center gap-2 justify-center">
            <Button size="sm" variant="outline" onClick={() => navigate('/')}>
              <ArrowLeft className="w-3.5 h-3.5 mr-1" /> 返回首页
            </Button>
            <Button size="sm" onClick={handleRefresh} className="bg-blue-600 hover:bg-blue-700">
              <RefreshCw className="w-3.5 h-3.5 mr-1" /> 刷新查看
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-48px)] flex flex-col">
      {/* 顶部工具栏 */}
      <div className="shrink-0 border-b border-gray-200 bg-white px-4 py-2 flex items-center gap-3">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => navigate('/')}
          className="h-7 text-xs gap-1 text-gray-600"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> 返回
        </Button>

        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-medium text-gray-800 truncate">
            {detail?.metadata?.feedItemTitle || '深入研究报告'}
          </h2>
          {detail?.metadata?.completedAt && (
            <span className="text-[10px] text-gray-400">
              完成于 {new Date(detail.metadata.completedAt).toLocaleString('zh-CN')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={handleRefresh}
            className="h-7 text-xs gap-1"
          >
            <RefreshCw className="w-3 h-3" /> 刷新
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleOpenExternal}
            className="h-7 text-xs gap-1"
          >
            <ExternalLink className="w-3 h-3" /> 新标签页
          </Button>
        </div>
      </div>

      {/* 报告 iframe */}
      <div className="flex-1 bg-gray-100">
        <iframe
          src={`${reportUrl}?t=${refreshKey}`}
          className="w-full h-full border-0"
          title="深入研究报告"
          sandbox="allow-scripts allow-same-origin"
        />
      </div>
    </div>
  )
}
