import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import type { CompetitorEntry } from "@/types"

const threatConfig = {
  high: { label: "高", variant: "destructive" as const },
  medium: { label: "中", variant: "warning" as const },
  low: { label: "低", variant: "success" as const },
}

interface CompetitorTableProps {
  competitors: CompetitorEntry[]
}

export function CompetitorTable({ competitors }: CompetitorTableProps) {
  if (competitors.length === 0) return null

  return (
    <Card elevation={1}>
      <CardHeader className="pb-0">
        <CardTitle className="text-base flex items-center gap-2">
          <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
          竞品矩阵
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 mt-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[140px]">竞品</TableHead>
              <TableHead className="w-[80px]">威胁等级</TableHead>
              <TableHead>最新动态</TableHead>
              <TableHead className="w-[200px]">备注</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {competitors.map((comp, index) => {
              const threat = threatConfig[comp.threatLevel]
              return (
                <TableRow key={index}>
                  <TableCell className="font-medium text-foreground">
                    {comp.name}
                  </TableCell>
                  <TableCell>
                    <Badge variant={threat.variant} className="text-[11px]">
                      {threat.label}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <ul className="flex flex-col gap-0.5">
                      {comp.recentMoves.map((move, i) => (
                        <li key={i} className="text-sm text-foreground leading-relaxed">
                          {move}
                        </li>
                      ))}
                    </ul>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {comp.notes}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
