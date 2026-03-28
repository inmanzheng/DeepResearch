import { useState, useCallback } from 'react'
import { Copy, Check, Download, ChevronDown, ChevronUp } from 'lucide-react'
import type { PromptPackage, PromptStage } from '@/types'

interface PromptDisplayProps {
  /** Prompt 包装数据 */
  prompt: PromptPackage
  /** 当前阶段描述 */
  stageLabel: string
  /** 阶段描述文字 */
  stageDescription?: string
  /** 操作完成后的回调（用户表示已复制到 CodeBuddy） */
  onDone?: () => void
}

const STAGE_NAMES: Record<PromptStage, string> = {
  decompose: '方向分解',
  search: '搜索执行',
  deep_dive: '深入研究',
  report: '报告生成',
  feedback: '反馈微调',
}

const STAGE_COLORS: Record<PromptStage, string> = {
  decompose: 'bg-purple-50 border-purple-200 text-purple-700',
  search: 'bg-blue-50 border-blue-200 text-blue-700',
  deep_dive: 'bg-amber-50 border-amber-200 text-amber-700',
  report: 'bg-green-50 border-green-200 text-green-700',
  feedback: 'bg-gray-50 border-gray-200 text-gray-700',
}

export function PromptDisplay({
  prompt,
  stageLabel,
  stageDescription,
  onDone,
}: PromptDisplayProps) {
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const stage = prompt.skill.replace('deep-research-', '') as PromptStage
  const promptText = JSON.stringify(prompt, null, 2)

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(promptText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback: select all
      const textarea = document.getElementById('prompt-textarea') as HTMLTextAreaElement
      if (textarea) {
        textarea.select()
        document.execCommand('copy')
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    }
  }, [promptText])

  const handleDownload = useCallback(() => {
    const blob = new Blob([promptText], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${prompt.context.taskId}-${stage}-prompt.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [promptText, prompt.context.taskId, stage])

  return (
    <div className="rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/50 p-6 space-y-4">
      {/* 标题区域 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border ${STAGE_COLORS[stage]}`}
          >
            {STAGE_NAMES[stage]}
          </span>
          <h3 className="text-lg font-semibold text-gray-800">{stageLabel}</h3>
        </div>
      </div>

      {/* 阶段描述 */}
      {stageDescription && (
        <p className="text-sm text-gray-500">{stageDescription}</p>
      )}

      {/* 操作指引 */}
      <div className="bg-white rounded-lg p-4 border border-blue-100 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-600 text-xs font-bold">
            1
          </span>
          点击下方按钮复制 Prompt
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-600 text-xs font-bold">
            2
          </span>
          粘贴到 CodeBuddy 对话框，等待执行完成
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-600 text-xs font-bold">
            3
          </span>
          将 CodeBuddy 返回的 JSON 结果粘贴到下方「导入结果」区域
        </div>
      </div>

      {/* Prompt 内容区域 */}
      <div className="relative">
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 transition-colors"
          >
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            {expanded ? '收起 Prompt 内容' : '展开查看 Prompt 内容'}
          </button>
          <span className="text-xs text-gray-400">
            {promptText.length.toLocaleString()} 字符
          </span>
        </div>

        {expanded && (
          <textarea
            id="prompt-textarea"
            value={promptText}
            readOnly
            className="w-full h-64 p-4 rounded-lg border border-gray-200 bg-gray-50 
                       font-mono text-xs text-gray-700 resize-y
                       focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        )}
      </div>

      {/* 操作按钮 */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleCopy}
          className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-medium text-sm
                      transition-all duration-200
                      ${
                        copied
                          ? 'bg-green-600 text-white shadow-green-200'
                          : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-200'
                      } shadow-lg`}
        >
          {copied ? (
            <>
              <Check className="w-4 h-4" />
              已复制！
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              一键复制 Prompt
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm
                     border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
        >
          <Download className="w-4 h-4" />
          下载 JSON
        </button>

        {onDone && (
          <button
            type="button"
            onClick={onDone}
            className="ml-auto px-4 py-2.5 rounded-lg font-medium text-sm
                       text-blue-600 hover:bg-blue-50 transition-colors"
          >
            已完成，下一步 →
          </button>
        )}
      </div>
    </div>
  )
}
