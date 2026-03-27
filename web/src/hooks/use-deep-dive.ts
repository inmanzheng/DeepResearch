import { useState, useEffect, useCallback } from 'react'
import type { DeepDiveTask, DeepDiveDetail } from '@/types'

const API_BASE = '/api/researches'

/** 获取某个研究下的所有深入研究列表 */
export function useDeepDives(researchId: string | undefined) {
  const [dives, setDives] = useState<DeepDiveTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDives = useCallback(async () => {
    if (!researchId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/${researchId}/deep-dives`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '获取深入研究列表失败')
      setDives(data.data || [])
    } catch (err: any) {
      console.error('Failed to fetch deep dives:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [researchId])

  useEffect(() => {
    fetchDives()
  }, [fetchDives])

  return { dives, loading, error, refetch: fetchDives }
}

/** 获取单个深入研究详情 */
export function useDeepDiveDetail(researchId: string | undefined, diveId: string | undefined) {
  const [detail, setDetail] = useState<DeepDiveDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDetail = useCallback(async () => {
    if (!researchId || !diveId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/${researchId}/deep-dives/${diveId}`)
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '深入研究不存在')
      }
      const data = await res.json()
      setDetail(data.data)
    } catch (err: any) {
      console.error('Failed to fetch deep dive detail:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [researchId, diveId])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  return { detail, loading, error, refetch: fetchDetail }
}

/** 创建一次深入研究 */
export async function createDeepDive(
  researchId: string,
  params: {
    sourceType: 'key-finding' | 'insight'
    sourceFinding: {
      title: string
      content: string
      sources: string[]
      relevanceScore?: number
    }
  }
): Promise<{ diveId: string }> {
  const res = await fetch(`${API_BASE}/${researchId}/deep-dives`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '创建深入研究失败')
  return data.data
}
