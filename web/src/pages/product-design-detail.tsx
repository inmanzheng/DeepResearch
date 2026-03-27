import { useState, useCallback } from "react"
import { useParams, Link, useNavigate } from "react-router-dom"
import { useProductDesignDetail } from "@/hooks/use-product-design"
import { usePrototypes } from "@/hooks/use-prototype"
import { createPrototype } from "@/hooks/use-prototype"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PrototypeCard } from "@/components/research/prototype-card"

export default function ProductDesignDetail() {
  const { id: researchId, designId } = useParams<{ id: string; designId: string }>()
  const { design, loading, error } = useProductDesignDetail(researchId, designId)
  const { prototypes, refetch: refetchPrototypes } = usePrototypes(researchId)
  const navigate = useNavigate()
  const [protoLoading, setProtoLoading] = useState(false)

  const handleCreatePrototype = useCallback(async () => {
    if (!researchId || !designId) return
    setProtoLoading(true)
    try {
      const { protoId } = await createPrototype(researchId, {
        productDesignId: designId,
      })
      navigate(`/research/${researchId}/prototype/${protoId}`)
    } catch (err) {
      console.error("创建原型失败:", err)
    } finally {
      setProtoLoading(false)
    }
  }, [researchId, designId, navigate])

  // 加载状态
  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-3">
          <svg className="w-8 h-8 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-sm text-muted-foreground">加载产品方案...</span>
        </div>
      </div>
    )
  }

  // 错误状态
  if (error || !design) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-4">
        <div className="w-12 h-12 rounded-full bg-[var(--destructive)]/10 flex items-center justify-center">
          <svg className="w-6 h-6 text-[var(--destructive)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
        </div>
        <p className="text-sm text-muted-foreground">{error || "产品方案不存在"}</p>
        <Link to={`/research/${researchId}`}>
          <Button variant="outline" size="sm">返回研究详情</Button>
        </Link>
      </div>
    )
  }

  // 方案还在生成中
  if (design.status === "generating") {
    return (
      <div className="max-w-5xl mx-auto px-6 py-6">
        <Breadcrumb researchId={researchId!} />
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <svg className="w-10 h-10 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <p className="text-sm text-muted-foreground">AI 正在生成产品方案...</p>
          <p className="text-xs text-muted-foreground">通常需要 10-30 秒</p>
        </div>
      </div>
    )
  }

  // 按优先级分类功能
  const p0Features = design.features.filter((f) => f.priority === "P0")
  const p1Features = design.features.filter((f) => f.priority === "P1")
  const p2Features = design.features.filter((f) => f.priority === "P2")

  // 关联到此设计的原型
  const relatedPrototypes = prototypes.filter((p) => p.productDesignId === designId)

  return (
    <div className="max-w-5xl mx-auto px-6 py-6">
      {/* 面包屑 */}
      <Breadcrumb researchId={researchId!} />

      {/* 页面标题 */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <Badge variant="muted" className="text-[11px] font-normal mb-1.5">
            产品设计方案
          </Badge>
          <h1 className="text-xl font-semibold text-foreground leading-snug">{design.name}</h1>
        </div>
        <Badge variant="success" className="shrink-0">已完成</Badge>
      </div>

      <div className="flex flex-col gap-6">
        {/* 方案概述 */}
        <Card elevation={1}>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14,2 14,8 20,8" />
              </svg>
              方案概述
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">{design.overview}</p>
          </CardContent>
        </Card>

        {/* 核心功能 */}
        <section>
          <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
              <line x1="9" y1="21" x2="9" y2="9" />
            </svg>
            核心功能
          </h2>

          {/* P0 功能 */}
          {p0Features.length > 0 && (
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="destructive" className="text-[11px]">P0 必须有</Badge>
              </div>
              <div className="flex flex-col gap-2">
                {p0Features.map((f, i) => (
                  <FeatureItem key={i} feature={f} />
                ))}
              </div>
            </div>
          )}

          {/* P1 功能 */}
          {p1Features.length > 0 && (
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="warning" className="text-[11px]">P1 应该有</Badge>
              </div>
              <div className="flex flex-col gap-2">
                {p1Features.map((f, i) => (
                  <FeatureItem key={i} feature={f} />
                ))}
              </div>
            </div>
          )}

          {/* P2 功能 */}
          {p2Features.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="muted" className="text-[11px]">P2 锦上添花</Badge>
              </div>
              <div className="flex flex-col gap-2">
                {p2Features.map((f, i) => (
                  <FeatureItem key={i} feature={f} />
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 用户流程 */}
        {design.userFlows.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="22,12 18,12 15,21 9,3 6,12 2,12" />
              </svg>
              用户流程
            </h2>
            <div className="flex flex-col gap-4">
              {design.userFlows.map((flow, i) => (
                <Card key={i} elevation={1}>
                  <CardContent className="p-4">
                    <h3 className="text-sm font-medium text-foreground mb-3">{flow.name}</h3>
                    <div className="flex flex-col gap-2">
                      {flow.steps.map((step, j) => (
                        <div key={j} className="flex items-start gap-3">
                          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] text-[11px] font-semibold shrink-0 mt-0.5">
                            {j + 1}
                          </span>
                          <span className="text-sm text-foreground leading-relaxed">{step}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* 关键交互说明 */}
        {design.interactions.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
              关键交互
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {design.interactions.map((inter, i) => (
                <Card key={i} elevation={1}>
                  <CardContent className="p-4">
                    <h4 className="text-xs font-medium text-muted-foreground mb-1">{inter.screen}</h4>
                    <p className="text-sm text-foreground leading-relaxed">{inter.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* 预期效果 */}
        {design.expectedOutcomes.length > 0 && (
          <Card elevation={1}>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="9,11 12,14 22,4" />
                  <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
                </svg>
                预期效果
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2">
                {design.expectedOutcomes.map((outcome, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                    <svg className="w-3.5 h-3.5 text-[var(--success)] mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="20,6 9,17 4,12" />
                    </svg>
                    <span className="leading-relaxed">{outcome}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* 已有原型列表 */}
        {relatedPrototypes.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
              已生成原型
            </h2>
            <div className="flex flex-col gap-3">
              {relatedPrototypes.map((proto) => (
                <PrototypeCard key={proto.id} prototype={proto} researchId={researchId!} />
              ))}
            </div>
          </section>
        )}

        {/* 底部操作：生成可交互原型 */}
        <div className="mt-4 flex justify-center">
          <Button
            size="lg"
            onClick={handleCreatePrototype}
            loading={protoLoading}
            className="gap-2"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
            生成可交互原型
          </Button>
        </div>
      </div>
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
      <span className="text-foreground font-medium">产品方案</span>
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

function FeatureItem({ feature }: { feature: { name: string; description: string; priority: string } }) {
  return (
    <Card elevation={0}>
      <CardContent className="p-3">
        <h4 className="text-sm font-medium text-foreground">{feature.name}</h4>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{feature.description}</p>
      </CardContent>
    </Card>
  )
}
