/**
 * PromptImportPanel — Prompt 展示 + 结果导入弹窗
 *
 * 模态弹窗：
 * - 上半部：Prompt 文本（等宽字体，深色背景，复制按钮）
 * - 下半部：JSON 粘贴区 + 校验状态 + 导入按钮
 */

import { useState } from 'react'
import { Copy, Check, Upload, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'

interface PromptImportPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  prompt: string | null
  promptLoading?: boolean
  onImport: (text: string) => Promise<void>
  importLoading?: boolean
  /** 验证结果回调，如果提供则在粘贴时实时校验 */
  onValidate?: (text: string) => { valid: boolean; errors: string[]; warnings: string[] }
}

export function PromptImportPanel({
  open,
  onOpenChange,
  title,
  description,
  prompt,
  promptLoading,
  onImport,
  importLoading,
  onValidate,
}: PromptImportPanelProps) {
  const [copied, setCopied] = useState(false)
  const [resultText, setResultText] = useState('')
  const [validationState, setValidationState] = useState<{
    valid: boolean
    errors: string[]
    warnings: string[]
  } | null>(null)

  const handleCopy = async () => {
    if (!prompt) return
    await navigator.clipboard.writeText(prompt)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleTextChange = (text: string) => {
    setResultText(text)
    if (text.trim() && onValidate) {
      const result = onValidate(text)
      setValidationState(result)
    } else {
      setValidationState(null)
    }
  }

  const handleImport = async () => {
    await onImport(resultText)
    setResultText('')
    setValidationState(null)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-base">{title}</DialogTitle>
          {description && <DialogDescription className="text-xs">{description}</DialogDescription>}
        </DialogHeader>

        <div className="flex-1 flex flex-col gap-4 overflow-hidden">
          {/* Prompt 展示区 */}
          <div className="relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-gray-500">1. 复制 Prompt 到 CodeBuddy 执行</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleCopy}
                disabled={!prompt}
                className="h-6 text-xs px-2"
              >
                {copied ? (
                  <><Check className="w-3 h-3 mr-1 text-green-500" /> 已复制</>
                ) : (
                  <><Copy className="w-3 h-3 mr-1" /> 复制</>
                )}
              </Button>
            </div>
            <ScrollArea className="h-[180px]">
              <div className="bg-gray-900 rounded-lg p-3">
                {promptLoading ? (
                  <div className="flex items-center justify-center py-8 text-gray-400">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    <span className="text-xs">生成中...</span>
                  </div>
                ) : prompt ? (
                  <pre className="text-xs text-gray-200 font-mono whitespace-pre-wrap leading-relaxed">
                    {prompt}
                  </pre>
                ) : (
                  <div className="text-xs text-gray-500 py-8 text-center">
                    点击生成按钮获取 Prompt
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>

          {/* 结果导入区 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-gray-500">2. 粘贴执行结果（JSON）</span>
              {validationState && (
                <div className="flex items-center gap-1">
                  {validationState.valid ? (
                    <Badge className="bg-green-50 text-green-700 border-green-200 text-[10px] px-1.5 py-0">
                      <CheckCircle2 className="w-2.5 h-2.5 mr-0.5" /> 格式正确
                    </Badge>
                  ) : (
                    <Badge className="bg-red-50 text-red-600 border-red-200 text-[10px] px-1.5 py-0">
                      <AlertCircle className="w-2.5 h-2.5 mr-0.5" /> {validationState.errors.length} 个错误
                    </Badge>
                  )}
                  {validationState.warnings.length > 0 && (
                    <Badge className="bg-amber-50 text-amber-600 border-amber-200 text-[10px] px-1.5 py-0">
                      {validationState.warnings.length} 个警告
                    </Badge>
                  )}
                </div>
              )}
            </div>
            <Textarea
              value={resultText}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder='粘贴 CodeBuddy 返回的 JSON 结果...'
              className="font-mono text-xs min-h-[140px] resize-none"
            />
            {/* 错误提示 */}
            {validationState && !validationState.valid && (
              <div className="mt-1.5 space-y-0.5">
                {validationState.errors.map((err, i) => (
                  <p key={i} className="text-[10px] text-red-500 flex items-start gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" /> {err}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="h-8 text-xs">
            取消
          </Button>
          <Button
            onClick={handleImport}
            disabled={!resultText.trim() || importLoading || (validationState !== null && !validationState.valid)}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700"
          >
            {importLoading ? (
              <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> 导入中...</>
            ) : (
              <><Upload className="w-3 h-3 mr-1" /> 导入结果</>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
