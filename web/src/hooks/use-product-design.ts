import { useState, useEffect, useCallback } from 'react'
import type { ProductDesign } from '@/types'

const API_BASE = '/api/researches'

/** 获取某个研究下的所有产品设计方案列表 */
export function useProductDesigns(researchId: string | undefined) {
  const [designs, setDesigns] = useState<ProductDesign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDesigns = useCallback(async () => {
    if (!researchId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/${researchId}/product-designs`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '获取产品方案列表失败')
      setDesigns(data.data || [])
    } catch (err: any) {
      console.error('Failed to fetch product designs:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [researchId])

  useEffect(() => {
    fetchDesigns()
  }, [fetchDesigns])

  return { designs, loading, error, refetch: fetchDesigns }
}

/** 获取单个产品方案详情 */
export function useProductDesignDetail(researchId: string | undefined, designId: string | undefined) {
  const [design, setDesign] = useState<ProductDesign | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDetail = useCallback(async () => {
    if (!researchId || !designId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/${researchId}/product-designs/${designId}`)
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '产品方案不存在')
      }
      const data = await res.json()
      setDesign(data.data)
    } catch (err: any) {
      console.error('Failed to fetch product design detail:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [researchId, designId])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  return { design, loading, error, refetch: fetchDetail }
}

/** 创建产品设计方案 */
export async function createProductDesign(
  researchId: string,
  params: {
    sourceType: 'research' | 'deep-dive'
    sourceId: string
  }
): Promise<{ designId: string }> {
  const res = await fetch(`${API_BASE}/${researchId}/product-designs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '创建产品方案失败')
  return data.data
}
