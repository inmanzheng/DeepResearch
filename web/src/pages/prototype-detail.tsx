import { useState, useCallback, useRef } from "react"
import { useParams, Link } from "react-router-dom"
import { usePrototypeDetail, usePrototypeHtml, regeneratePrototype } from "@/hooks/use-prototype"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export default function PrototypeDetail() {
  const { id: researchId, protoId } = useParams<{ id: string; protoId: string }>()
  const { prototype, loading, error, refetch } = usePrototypeDetail(researchId, protoId)
  const { html, loading: htmlLoading, refetch: refetchHtml } = usePrototypeHtml(
    prototype?.status === "completed" ? researchId : undefined,
    prototype?.status === "completed" ? protoId : undefined
  )

  const [regenLoading, setRegenLoading] = useState(false)
  const [showSource, setShowSource] = useState(false)
  const [copied, setCopied] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const handleRegenerate = useCallback(async () => {
    if (!researchId || !protoId) return
    setRegenLoading(true)
    try {
      await regeneratePrototype(researchId, protoId)
      // 轮询等待完成
      const poll = setInterval(async () => {
        await refetch()
        await refetchHtml()
      }, 3000)
      setTimeout(() => clearInterval(poll), 120000) // 2分钟超时
    } catch (err) {
      console.error("重新生成失败:", err)
    } finally {
      setRegenLoading(false)
    }
  }, [researchId, protoId, refetch, refetchHtml])

  const handleCopySource = useCallback(() => {
    if (!html) return
    navigator.clipboard.writeText(html).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [html])

  // 加载状态
  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-3">
          <svg className="w-8 h-8 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-sm text-muted-foreground">加载原型...</span>
        </div>
      </div>
    )
  }

  // 错误状态
  if (error || !prototype) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-4">
        <div className="w-12 h-12 rounded-full bg-[var(--destructive)]/10 flex items-center justify-center">
          <svg className="w-6 h-6 text-[var(--destructive)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
        </div>
        <p className="text-sm text-muted-foreground">{error || "原型不存在"}</p>
        <Link to={`/research/${researchId}`}>
          <Button variant="outline" size="sm">返回研究详情</Button>
        </Link>
      </div>
    )
  }

  // 生成中状态
  if (prototype.status === "generating") {
    return (
      <div className="max-w-5xl mx-auto px-6 py-6">
        <Breadcrumb researchId={researchId!} />
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <svg className="w-10 h-10 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <p className="text-sm text-muted-foreground">AI 正在生成可交互原型...</p>
          <p className="text-xs text-muted-foreground">通常需要 15-45 秒</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-6">
      {/* 面包屑 */}
      <Breadcrumb researchId={researchId!} />

      {/* 页面标题 */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <Badge variant="muted" className="text-[11px] font-normal mb-1.5">
            可交互原型
          </Badge>
          <h1 className="text-xl font-semibold text-foreground leading-snug">原型预览</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {prototype.status === "completed" && (
            <Badge variant="success" className="text-[11px]">已完成</Badge>
          )}
          {prototype.status === "failed" && (
            <Badge variant="destructive" className="text-[11px]">失败</Badge>
          )}
        </div>
      </div>

      {/* 操作栏 */}
      <div className="flex items-center gap-2 mb-4">
        <Button
          variant={showSource ? "default" : "outline"}
          size="sm"
          className="gap-1.5"
          onClick={() => setShowSource(!showSource)}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="16,18 22,12 16,6" />
            <polyline points="8,6 2,12 8,18" />
          </svg>
          {showSource ? "预览模式" : "查看源码"}
        </Button>
        {html && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={handleCopySource}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            {copied ? "已复制" : "复制源码"}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={handleRegenerate}
          loading={regenLoading}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0118.8-4.3M22 12.5a10 10 0 01-18.8 4.3" />
          </svg>
          重新生成
        </Button>
      </div>

      {/* 预览区域 */}
      {prototype.status === "completed" && (
        <>
          {showSource ? (
            /* 源码视图 */
            <Card elevation={1}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="16,18 22,12 16,6" />
                    <polyline points="8,6 2,12 8,18" />
                  </svg>
                  HTML 源代码
                </CardTitle>
              </CardHeader>
              <CardContent>
                {htmlLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <svg className="w-6 h-6 animate-spin text-muted-foreground" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  </div>
                ) : html ? (
                  <pre className="overflow-auto max-h-[600px] p-4 rounded-md bg-[var(--gray-50)] text-xs font-mono text-foreground leading-relaxed">
                    <code>{html}</code>
                  </pre>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-8">加载源码失败</p>
                )}
              </CardContent>
            </Card>
          ) : (
            /* iframe 预览 */
            <Card elevation={2} className="overflow-hidden">
              <div className="bg-[var(--gray-50)] px-4 py-2 flex items-center gap-2 border-b border-[var(--gray-alpha-200)]">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-[var(--destructive)]/30" />
                  <div className="w-3 h-3 rounded-full bg-[var(--warning)]/30" />
                  <div className="w-3 h-3 rounded-full bg-[var(--success)]/30" />
                </div>
                <div className="flex-1 bg-white rounded-md px-3 py-1 text-xs text-muted-foreground border border-[var(--gray-alpha-200)]">
                  prototype://preview
                </div>
              </div>
              {htmlLoading ? (
                <div className="flex items-center justify-center py-24 bg-white">
                  <svg className="w-8 h-8 animate-spin text-muted-foreground" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                </div>
              ) : html ? (
                <iframe
                  ref={iframeRef}
                  srcDoc={html}
                  className="w-full border-0 bg-white"
                  style={{ minHeight: "600px", height: "70vh" }}
                  sandbox="allow-scripts allow-same-origin"
                  title="原型预览"
                />
              ) : (
                <div className="flex items-center justify-center py-24 bg-white">
                  <p className="text-sm text-muted-foreground">加载原型失败</p>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* 失败状态 */}
      {prototype.status === "failed" && (
        <Card elevation={1} className="border-[var(--destructive)]/20">
          <CardContent className="p-6 flex flex-col items-center gap-3">
            <svg className="w-10 h-10 text-[var(--destructive)]/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="10" />
              <path d="M15 9l-6 6M9 9l6 6" />
            </svg>
            <p className="text-sm text-muted-foreground">原型生成失败</p>
            <Button variant="outline" size="sm" onClick={handleRegenerate} loading={regenLoading}>
              重新生成
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function Breadcrumb({ researchId }: { researchId: string }) {
  return (
    <nav className="flex items-center gap-1.5 text-sm mb-5 flex-wrap">
      <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
        研究列表
      </Link>
      <ChevronRight />
      <Link to={`/research/${researchId}`} className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
        研究详情
      </Link>
      <ChevronRight />
      <span className="text-foreground font-medium">原型预览</span>
    </nav>
  )
}

function ChevronRight() {
  return (
    <svg className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}
