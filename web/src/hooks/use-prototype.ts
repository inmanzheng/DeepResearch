import { useState, useEffect, useCallback } from 'react'
import type { Prototype } from '@/types'

const API_BASE = '/api/researches'

/** 获取某个研究下的所有原型列表 */
export function usePrototypes(researchId: string | undefined) {
  const [prototypes, setPrototypes] = useState<Prototype[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchPrototypes = useCallback(async () => {
    if (!researchId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/${researchId}/prototypes`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '获取原型列表失败')
      setPrototypes(data.data || [])
    } catch (err: any) {
      console.error('Failed to fetch prototypes:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [researchId])

  useEffect(() => {
    fetchPrototypes()
  }, [fetchPrototypes])

  return { prototypes, loading, error, refetch: fetchPrototypes }
}

/** 获取单个原型详情 */
export function usePrototypeDetail(researchId: string | undefined, protoId: string | undefined) {
  const [prototype, setPrototype] = useState<Prototype | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDetail = useCallback(async () => {
    if (!researchId || !protoId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/${researchId}/prototypes/${protoId}`)
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '原型不存在')
      }
      const data = await res.json()
      setPrototype(data.data)
    } catch (err: any) {
      console.error('Failed to fetch prototype detail:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [researchId, protoId])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  return { prototype, loading, error, refetch: fetchDetail }
}

/** 获取原型 HTML 内容（用于 iframe 渲染） */
export function usePrototypeHtml(researchId: string | undefined, protoId: string | undefined) {
  const [html, setHtml] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchHtml = useCallback(async () => {
    if (!researchId || !protoId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/${researchId}/prototypes/${protoId}/html`)
      if (!res.ok) throw new Error('原型 HTML 文件不存在')
      const text = await res.text()
      setHtml(text)
    } catch (err: any) {
      console.error('Failed to fetch prototype HTML:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [researchId, protoId])

  useEffect(() => {
    fetchHtml()
  }, [fetchHtml])

  return { html, loading, error, refetch: fetchHtml }
}

/** 创建可交互原型 */
export async function createPrototype(
  researchId: string,
  params: {
    productDesignId: string
  }
): Promise<{ protoId: string }> {
  const res = await fetch(`${API_BASE}/${researchId}/prototypes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '创建原型失败')
  return data.data
}

/** 重新生成原型 */
export async function regeneratePrototype(
  researchId: string,
  protoId: string
): Promise<{ protoId: string }> {
  const res = await fetch(`${API_BASE}/${researchId}/prototypes/${protoId}/regenerate`, {
    method: 'POST',
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '重新生成原型失败')
  return data.data
}
