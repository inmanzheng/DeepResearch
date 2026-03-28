/**
 * FeedToolbar — 信息流工具栏
 *
 * 排序 / 筛选 / 搜索 / 操作按钮
 */

import { Search, ArrowUpDown, SlidersHorizontal } from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { FeedQueryParams } from '@/types'

interface FeedToolbarProps {
  params: FeedQueryParams
  onParamsChange: (updates: Partial<FeedQueryParams>) => void
  dimensions: string[]
  sources: string[]
  totalResults: number
}

export function FeedToolbar({
  params,
  onParamsChange,
  dimensions,
  sources,
  totalResults,
}: FeedToolbarProps) {
  return (
    <div className="flex items-center gap-2 py-2 px-1">
      {/* 排序 */}
      <div className="flex items-center gap-1">
        <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
        <Select
          value={params.sortBy || 'importedAt'}
          onValueChange={(val) => onParamsChange({ sortBy: val as FeedQueryParams['sortBy'] })}
        >
          <SelectTrigger className="h-7 text-xs w-[100px] border-gray-200">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="importedAt">最新导入</SelectItem>
            <SelectItem value="relevanceScore">相关性</SelectItem>
            <SelectItem value="innovationScore">创新性</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* 维度筛选 */}
      <div className="flex items-center gap-1">
        <SlidersHorizontal className="w-3.5 h-3.5 text-gray-400" />
        <Select
          value={params.dimension || '__all__'}
          onValueChange={(val) => onParamsChange({ dimension: val === '__all__' ? undefined : val })}
        >
          <SelectTrigger className="h-7 text-xs w-[130px] border-gray-200">
            <SelectValue placeholder="全部维度" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">全部维度</SelectItem>
            {dimensions.map((d) => (
              <SelectItem key={d} value={d}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* 来源筛选 */}
      <Select
        value={params.source || '__all__'}
        onValueChange={(val) => onParamsChange({ source: val === '__all__' ? undefined : val })}
      >
        <SelectTrigger className="h-7 text-xs w-[110px] border-gray-200">
          <SelectValue placeholder="全部来源" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">全部来源</SelectItem>
          {sources.map((s) => (
            <SelectItem key={s} value={s}>{s}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* 标记筛选 */}
      <Select
        value={params.userMark === undefined || params.userMark === null ? '__all__' : params.userMark}
        onValueChange={(val) => onParamsChange({ userMark: val === '__all__' ? undefined : val as any })}
      >
        <SelectTrigger className="h-7 text-xs w-[90px] border-gray-200">
          <SelectValue placeholder="全部标记" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">全部</SelectItem>
          <SelectItem value="valuable">✅ 有价值</SelectItem>
          <SelectItem value="irrelevant">❌ 无关</SelectItem>
        </SelectContent>
      </Select>

      {/* 搜索框 */}
      <div className="flex-1 relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
        <Input
          placeholder="搜索标题、摘要、产品联想..."
          className="h-7 text-xs pl-7 border-gray-200"
          value={params.keyword || ''}
          onChange={(e) => onParamsChange({ keyword: e.target.value || undefined })}
        />
      </div>

      {/* 结果计数 */}
      <span className="text-[10px] text-gray-400 shrink-0">{totalResults} 条</span>
    </div>
  )
}
