import { useState, useEffect, useCallback } from 'react'
import type { ResearchTask, ResearchDetail, ResearchConfig } from '@/types'

const API_BASE = '/api/researches'

export function useResearches() {
  const [tasks, setTasks] = useState<ResearchTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchTasks = useCallback(async () => {
    setLoading(true)
    setError(null)
    fetch(API_BASE)
      .then((res) => res.json())
      .then((data) => {
        setTasks(data.data || [])
        setLoading(false)
      })
      .catch((err) => {
        console.error('Failed to fetch researches:', err)
        setError(err.message)
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    fetchTasks()
  }, [fetchTasks])

  return { tasks, loading, error, refetch: fetchTasks }
}

export function useResearchDetail(id: string | undefined) {
  const [detail, setDetail] = useState<ResearchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDetail = useCallback(async () => {
    if (!id) return

    setLoading(true)
    setError(null)
    fetch(`${API_BASE}/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error('研究课题不存在')
        return res.json()
      })
      .then((data) => {
        setDetail(data.data)
        setLoading(false)
      })
      .catch((err) => {
        console.error('Failed to fetch research detail:', err)
        setError(err.message)
        setLoading(false)
      })
  }, [id])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  return { detail, loading, error, refetch: fetchDetail }
}

export async function createResearch(params: {
  topic: string
  purpose?: string
  role?: string
  maxRounds?: number
  maxQueriesPerRound?: number
  cycleIntervalSeconds?: number
}): Promise<{ taskId: string }> {
  const res = await fetch(API_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '创建研究失败')
  return data.data
}

/** 暂停研究 */
export async function pauseResearch(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/${id}/pause`, { method: 'POST' })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || '暂停失败')
  }
}

/** 恢复研究 */
export async function resumeResearch(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/${id}/resume`, { method: 'POST' })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || '恢复失败')
  }
}

/** 停止研究 */
export async function stopResearch(id: string, reason?: string): Promise<void> {
  const res = await fetch(`${API_BASE}/${id}/stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || '停止失败')
  }
}

/** 更新研究配置 */
export async function updateConfig(
  id: string,
  config: Partial<ResearchConfig>
): Promise<ResearchConfig> {
  const res = await fetch(`${API_BASE}/${id}/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '更新配置失败')
  return data.data.config
}
