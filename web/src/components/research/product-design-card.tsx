import { Link } from "react-router-dom"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn, formatRelativeTime } from "@/lib/utils"
import type { ProductDesign } from "@/types"

const statusConfig = {
  generating: { label: "生成中", variant: "info" as const, dot: "bg-[var(--info)]" },
  completed: { label: "已完成", variant: "success" as const, dot: "bg-[var(--success)]" },
  failed: { label: "失败", variant: "destructive" as const, dot: "bg-[var(--destructive)]" },
}

interface ProductDesignCardProps {
  design: ProductDesign
  researchId: string
}

export function ProductDesignCard({ design, researchId }: ProductDesignCardProps) {
  const status = statusConfig[design.status]

  return (
    <Link to={`/research/${researchId}/product-design/${design.id}`} className="block group">
      <Card
        elevation={1}
        className="transition-all duration-200 hover:shadow-[var(--shadow-elevation-2)] hover:translate-y-[-1px] cursor-pointer"
      >
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-medium text-foreground leading-snug line-clamp-2 group-hover:text-[var(--primary)] transition-colors">
                {design.name}
              </h4>

              <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">
                {design.overview}
              </p>

              <div className="flex items-center gap-2 mt-2.5">
                <Badge variant="muted" className="text-[11px] font-normal">
                  {design.features.length} 个功能
                </Badge>
                <Badge variant="muted" className="text-[11px] font-normal">
                  {design.userFlows.length} 条流程
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {formatRelativeTime(design.createdAt)}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2 shrink-0">
              <Badge variant={status.variant} className="text-[11px]">
                <span className={cn("w-1.5 h-1.5 rounded-full mr-1.5 inline-block", status.dot)} />
                {status.label}
              </Badge>
              <span className="text-xs text-[var(--link)] opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 mt-1">
                查看
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
