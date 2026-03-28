/**
 * FeedCard — 信息流卡片组件（简化版）
 *
 * 展示单条搜索结果，包含：
 * - 双维度评分（相关性 + 创新性）
 * - 产品方案联想区
 * - 深入研究：直接复制 Prompt
 * - 查看报告：外层直接显示（如有已完成的报告）
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Telescope,
  Loader2,
  Copy,
  Check,
  FileText,
  Lightbulb,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { FeedItem, UserMark } from '@/types'
import { generateDeepDivePrompt } from '@/hooks/use-feed'

interface FeedCardProps {
  item: FeedItem
  onMark: (mark: UserMark) => void
  /** 已有的 deep-dive 信息（从索引恢复） */
  existingDive?: { diveId: string; status: string }
}

/** 相关性分 Badge */
function RelevanceBadge({ score }: { score: number }) {
  const color = score >= 8
    ? 'bg-blue-50 text-blue-700 border-blue-200'
    : score >= 5
      ? 'bg-blue-50/60 text-blue-500 border-blue-100'
      : 'bg-gray-50 text-gray-500 border-gray-200'
  return (
    <Badge className={`${color} text-[10px] px-1.5 py-0 font-medium gap-0.5`}>
      <span className="opacity-60">相关</span> {score}
    </Badge>
  )
}

/** 创新性分 Badge */
function InnovationBadge({ score }: { score: number }) {
  const color = score >= 8
    ? 'bg-purple-50 text-purple-700 border-purple-200'
    : score >= 5
      ? 'bg-purple-50/60 text-purple-500 border-purple-100'
      : 'bg-gray-50 text-gray-500 border-gray-200'
  return (
    <Badge className={`${color} text-[10px] px-1.5 py-0 font-medium gap-0.5`}>
      <Sparkles className="w-2.5 h-2.5" /> {score}
    </Badge>
  )
}

/** 难度 Badge */
function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const config: Record<string, { label: string; emoji: string; color: string }> = {
    easy: { label: '简单', emoji: '🟢', color: 'bg-green-50 text-green-700 border-green-200' },
    medium: { label: '中等', emoji: '🟡', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    hard: { label: '复杂', emoji: '🔴', color: 'bg-red-50 text-red-700 border-red-200' },
  }
  const c = config[difficulty] || config.medium
  return (
    <Badge className={`${c.color} text-[10px] px-1.5 py-0 font-medium`}>
      {c.emoji} {c.label}
    </Badge>
  )
}

export function FeedCard({ item, onMark: _onMark, existingDive }: FeedCardProps) {
  const navigate = useNavigate()
  const [diving, setDiving] = useState(false)
  const [diveId, setDiveId] = useState<string | null>(existingDive?.diveId ?? null)
  const [copied, setCopied] = useState(false)
  const [divePrompt, setDivePrompt] = useState<string | null>(
    existingDive ? '（已生成）' : null
  )

  const isHighValue = item.relevanceScore >= 8 || item.innovationScore >= 8
  const borderClass = isHighValue
    ? 'border-blue-200 bg-white'
    : 'border-gray-200 bg-white'

  // 已有 completed 报告时，记住其 diveId 用于「查看报告」
  const completedDiveId = existingDive?.status === 'completed' ? existingDive.diveId : null
  const hasReport = !!completedDiveId

  // 生成深入研究 Prompt 并立即复制
  const handleDeepDiveAndCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (diving) return

    // 如果已有 prompt，直接复制
    if (divePrompt && divePrompt !== '（已生成）') {
      await copyToClipboard(divePrompt)
      return
    }

    setDiving(true)
    try {
      const result = await generateDeepDivePrompt(item.id)
      setDivePrompt(result.prompt)
      setDiveId(result.id)
      // 自动复制到剪贴板
      await copyToClipboard(result.prompt)
    } catch (err) {
      console.error('生成深入研究 Prompt 失败:', err)
    } finally {
      setDiving(false)
    }
  }

  // 复制到剪贴板
  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = text
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // 查看报告 — 优先跳转已完成的报告
  const handleViewReport = (e: React.MouseEvent) => {
    e.stopPropagation()
    const targetId = completedDiveId || diveId
    if (targetId) {
      navigate(`/feed/deep-dive/${targetId}`)
    }
  }

  return (
    <div className={`group rounded-lg border ${borderClass} p-3 transition-all duration-200 hover:shadow-md hover:border-blue-300`}>
      {/* 标题行 */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-sm font-medium text-gray-900 line-clamp-1 flex-1 min-w-0">
              {item.title}
            </span>
          </div>

          {/* 评分 + 标签行 */}
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            <RelevanceBadge score={item.relevanceScore} />
            <InnovationBadge score={item.innovationScore} />
            {item.difficulty && <DifficultyBadge difficulty={item.difficulty} />}
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-gray-500">
              {item.sourceName}
            </Badge>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-gray-400">
              {item.dimension}
            </Badge>
            {item.recommended && (
              <Badge className="bg-gradient-to-r from-blue-500 to-purple-500 text-white text-[10px] px-1.5 py-0 border-0">
                推荐
              </Badge>
            )}
          </div>

          {/* 摘要 */}
          <p className="text-xs text-gray-500 mt-1.5 line-clamp-2">{item.snippet}</p>

          {/* 产品联想高亮区 */}
          {item.productIdea && (
            <div className="mt-2 rounded-md bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 p-2">
              <div className="flex items-center gap-1 mb-1">
                <Lightbulb className="w-3 h-3 text-blue-500" />
                <span className="text-[10px] font-medium text-blue-600">微信支付可以怎么做</span>
              </div>
              <p className="text-xs text-gray-700 leading-relaxed">{item.productIdea}</p>
              {item.prdTitle && (
                <div className="mt-1.5 flex items-center gap-1">
                  <span className="text-[10px] text-gray-400">PRD:</span>
                  <span className="text-xs font-medium text-blue-700">「{item.prdTitle}」</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 右侧操作按钮 */}
        <div className="flex flex-col gap-1.5 shrink-0">
          {/* 查看报告 — 最外层，有报告时突出显示 */}
          {hasReport && (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={handleViewReport}
                    className="p-1.5 rounded-md transition-all cursor-pointer bg-gradient-to-r from-green-50 to-emerald-50 text-green-600 hover:from-green-100 hover:to-emerald-100 hover:text-green-700 hover:shadow-sm"
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left"><p className="text-xs">查看报告</p></TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* 复制 Prompt / 深入研究 */}
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={handleDeepDiveAndCopy}
                  disabled={diving}
                  className={`p-1.5 rounded-md transition-all cursor-pointer disabled:opacity-50 ${
                    copied
                      ? 'bg-green-100 text-green-600'
                      : divePrompt
                        ? 'bg-blue-50 text-blue-500 hover:bg-blue-100 hover:text-blue-700'
                        : 'bg-gradient-to-r from-blue-50 to-indigo-50 text-blue-500 hover:from-blue-100 hover:to-indigo-100 hover:text-blue-700 hover:shadow-sm'
                  }`}
                >
                  {diving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : copied ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : divePrompt ? (
                    <Copy className="w-3.5 h-3.5" />
                  ) : (
                    <Telescope className="w-3.5 h-3.5" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">
                <p className="text-xs">
                  {diving ? '生成中...' : copied ? '已复制!' : divePrompt ? '复制 Prompt' : '深入研究'}
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </div>
  )
}
