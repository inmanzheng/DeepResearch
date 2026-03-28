import { useState, useCallback, useRef } from 'react'
import { Upload, AlertCircle, CheckCircle2, AlertTriangle, FileJson, Loader2 } from 'lucide-react'
import type { PromptStage } from '@/types'

interface ResultImporterProps {
  /** 当前阶段 */
  stage: PromptStage
  /** 阶段标签 */
  stageLabel: string
  /** 导入回调 — 传入原始 JSON 文本 */
  onImport: (jsonText: string) => Promise<{
    success: boolean
    error?: string
    warnings?: string[]
  }>
  /** 导入成功回调 */
  onSuccess?: () => void
  /** 是否正在加载 */
  loading?: boolean
}

const STAGE_PLACEHOLDER: Record<PromptStage, string> = {
  decompose: '将 CodeBuddy 返回的搜索方向 JSON 粘贴到这里...\n\n示例格式：\n{\n  "dimensions": [\n    {\n      "name": "维度名称",\n      "queries": [...]\n    }\n  ]\n}',
  search: '将 CodeBuddy 返回的搜索结果 JSON 粘贴到这里...\n\n示例格式：\n{\n  "items": [\n    {\n      "title": "...",\n      "url": "...",\n      "relevanceScore": 8\n    }\n  ]\n}',
  deep_dive: '将 CodeBuddy 返回的深入研究结果 JSON 粘贴到这里...',
  report: '将 CodeBuddy 返回的研究报告 JSON 粘贴到这里...\n\n示例格式：\n{\n  "report": {\n    "executiveSummary": "...",\n    "keyFindings": [...]\n  }\n}',
  feedback: '将 CodeBuddy 返回的调整后搜索方向 JSON 粘贴到这里...',
}

export function ResultImporter({
  stage,
  stageLabel,
  onImport,
  onSuccess,
  loading = false,
}: ResultImporterProps) {
  const [jsonText, setJsonText] = useState('')
  const [validationState, setValidationState] = useState<
    'idle' | 'valid' | 'invalid' | 'importing' | 'success' | 'error'
  >('idle')
  const [errorMsg, setErrorMsg] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  /** 实时校验 JSON */
  const handleTextChange = useCallback((text: string) => {
    setJsonText(text)
    setErrorMsg('')
    setWarnings([])

    if (!text.trim()) {
      setValidationState('idle')
      return
    }

    try {
      // 尝试解析 JSON（支持代码块包裹）
      let cleaned = text.trim()
      const codeBlockMatch = cleaned.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/)
      if (codeBlockMatch) {
        cleaned = codeBlockMatch[1].trim()
      }
      JSON.parse(cleaned)
      setValidationState('valid')
    } catch {
      // 尝试找 {} 范围
      const start = text.indexOf('{')
      const end = text.lastIndexOf('}')
      if (start !== -1 && end > start) {
        try {
          JSON.parse(text.substring(start, end + 1))
          setValidationState('valid')
          return
        } catch {
          // fall through
        }
      }
      setValidationState('invalid')
      setErrorMsg('JSON 格式不正确，请检查')
    }
  }, [])

  /** 执行导入 */
  const handleImport = useCallback(async () => {
    if (!jsonText.trim() || validationState !== 'valid') return

    setValidationState('importing')

    try {
      const result = await onImport(jsonText)

      if (result.success) {
        setValidationState('success')
        setWarnings(result.warnings || [])
        onSuccess?.()
      } else {
        setValidationState('error')
        setErrorMsg(result.error || '导入失败')
        setWarnings(result.warnings || [])
      }
    } catch (e: any) {
      setValidationState('error')
      setErrorMsg(e.message || '导入过程中出错')
    }
  }, [jsonText, validationState, onImport, onSuccess])

  /** 文件拖拽/选择导入 */
  const handleFileSelect = useCallback(
    (file: File) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        const text = e.target?.result as string
        if (text) {
          handleTextChange(text)
          setJsonText(text)
        }
      }
      reader.readAsText(file)
    },
    [handleTextChange]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const file = e.dataTransfer.files[0]
      if (file) handleFileSelect(file)
    },
    [handleFileSelect]
  )

  return (
    <div
      className="rounded-xl border-2 border-dashed border-green-300 bg-green-50/50 p-6 space-y-4"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* 标题 */}
      <div className="flex items-center gap-3">
        <span className="px-3 py-1 rounded-full text-xs font-semibold border bg-green-50 border-green-200 text-green-700">
          导入结果
        </span>
        <h3 className="text-lg font-semibold text-gray-800">
          {stageLabel}
        </h3>
      </div>

      <p className="text-sm text-gray-500">
        将 CodeBuddy 执行后返回的 JSON 结果粘贴到下方，或拖拽 JSON 文件到此区域。
      </p>

      {/* 文本输入区 */}
      <div className="relative">
        <textarea
          value={jsonText}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={STAGE_PLACEHOLDER[stage]}
          disabled={validationState === 'importing' || validationState === 'success'}
          className={`w-full h-48 p-4 rounded-lg border font-mono text-xs resize-y
                      transition-colors duration-200
                      focus:outline-none focus:ring-2
                      ${
                        validationState === 'valid'
                          ? 'border-green-300 bg-white focus:ring-green-300'
                          : validationState === 'invalid' || validationState === 'error'
                            ? 'border-red-300 bg-red-50/50 focus:ring-red-300'
                            : validationState === 'success'
                              ? 'border-green-400 bg-green-50 cursor-not-allowed'
                              : 'border-gray-200 bg-white focus:ring-blue-300'
                      }
                      disabled:opacity-60 disabled:cursor-not-allowed`}
        />

        {/* 校验状态图标 */}
        {jsonText.trim() && (
          <div className="absolute top-3 right-3">
            {validationState === 'valid' && (
              <CheckCircle2 className="w-5 h-5 text-green-500" />
            )}
            {(validationState === 'invalid' || validationState === 'error') && (
              <AlertCircle className="w-5 h-5 text-red-500" />
            )}
            {validationState === 'success' && (
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            )}
            {validationState === 'importing' && (
              <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
            )}
          </div>
        )}
      </div>

      {/* 错误/警告信息 */}
      {errorMsg && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200">
          <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{errorMsg}</p>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-amber-700">
            {warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {validationState === 'success' && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-green-50 border border-green-200">
          <CheckCircle2 className="w-4 h-4 text-green-600" />
          <p className="text-sm text-green-700 font-medium">导入成功！</p>
        </div>
      )}

      {/* 操作按钮 */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleImport}
          disabled={
            validationState !== 'valid' ||
            loading
          }
          className="flex items-center gap-2 px-6 py-2.5 rounded-lg font-medium text-sm
                     bg-green-600 text-white hover:bg-green-700 
                     disabled:opacity-50 disabled:cursor-not-allowed
                     shadow-lg shadow-green-200 transition-all duration-200"
        >
          {validationState === 'importing' || loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              导入中...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" />
              导入结果
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={validationState === 'importing' || validationState === 'success'}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm
                     border border-gray-200 text-gray-600 hover:bg-gray-50 
                     disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <FileJson className="w-4 h-4" />
          选择 JSON 文件
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) handleFileSelect(file)
          }}
        />

        {(validationState === 'success' || validationState === 'error') && (
          <button
            type="button"
            onClick={() => {
              setJsonText('')
              setValidationState('idle')
              setErrorMsg('')
              setWarnings([])
            }}
            className="ml-auto text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            清空重来
          </button>
        )}
      </div>
    </div>
  )
}
