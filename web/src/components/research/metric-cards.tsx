import { Card, CardContent } from "@/components/ui/card"
import { cn, formatNumber } from "@/lib/utils"

interface MetricItem {
  label: string
  value: number | string
  icon: React.ReactNode
  trend?: "up" | "down" | "neutral"
}

interface MetricCardsProps {
  metrics: MetricItem[]
  className?: string
}

export function MetricCards({ metrics, className }: MetricCardsProps) {
  return (
    <div className={cn("grid grid-cols-2 md:grid-cols-4 gap-4", className)}>
      {metrics.map((metric, index) => (
        <Card key={index} elevation={1} className="overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[var(--gray-50)] flex items-center justify-center text-muted-foreground shrink-0">
                {metric.icon}
              </div>
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground truncate">{metric.label}</p>
                <p className="text-2xl font-semibold text-foreground leading-tight mt-0.5">
                  {typeof metric.value === "number" ? formatNumber(metric.value) : metric.value}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
