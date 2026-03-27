import { Link } from "react-router-dom"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn, formatRelativeTime } from "@/lib/utils"
import type { Prototype } from "@/types"

const statusConfig = {
  generating: { label: "生成中", variant: "info" as const, dot: "bg-[var(--info)]" },
  completed: { label: "已完成", variant: "success" as const, dot: "bg-[var(--success)]" },
  failed: { label: "失败", variant: "destructive" as const, dot: "bg-[var(--destructive)]" },
}

interface PrototypeCardProps {
  prototype: Prototype
  researchId: string
}

export function PrototypeCard({ prototype, researchId }: PrototypeCardProps) {
  const status = statusConfig[prototype.status]

  return (
    <Link to={`/research/${researchId}/prototype/${prototype.id}`} className="block group">
      <Card
        elevation={1}
        className="transition-all duration-200 hover:shadow-[var(--shadow-elevation-2)] hover:translate-y-[-1px] cursor-pointer"
      >
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* 原型图标 */}
              <div className="w-10 h-10 rounded-md bg-[var(--primary)]/10 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-[var(--primary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
              </div>

              <div className="min-w-0">
                <h4 className="text-sm font-medium text-foreground group-hover:text-[var(--primary)] transition-colors">
                  可交互原型
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formatRelativeTime(prototype.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Badge variant={status.variant} className="text-[11px]">
                <span className={cn("w-1.5 h-1.5 rounded-full mr-1.5 inline-block", status.dot)} />
                {status.label}
              </Badge>
              <span className="text-xs text-[var(--link)] opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                预览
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
