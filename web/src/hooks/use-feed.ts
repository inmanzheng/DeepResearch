/**
 * useFeed — 信息流 Hook
 *
 * 封装所有 Feed API 函数：策略管理、信息流查询、导入、标记、Prompt 生成
 */

import { useState, useEffect, useCallback } from 'react'
import type {
  SearchStrategy,
  FeedItem,
  FeedQueryParams,
  FeedListResponse,
  FeedImportResult,
  FeedStats,
  UserMark,
} from '@/types'

const API_BASE = 'http://localhost:3001/api/feed'

// ─── 策略 API ───

export async function fetchStrategy(): Promise<SearchStrategy> {
  const res = await fetch(`${API_BASE}/strategy`)
  return res.json()
}

export async function saveStrategy(updates: Partial<SearchStrategy>): Promise<SearchStrategy> {
  const res = await fetch(`${API_BASE}/strategy`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  })
  return res.json()
}

// ─── 信息流 API ───

export async function fetchFeedItems(params: FeedQueryParams = {}): Promise<FeedListResponse> {
  const searchParams = new URLSearchParams()
  if (params.page) searchParams.set('page', String(params.page))
  if (params.pageSize) searchParams.set('pageSize', String(params.pageSize))
  if (params.sortBy) searchParams.set('sortBy', params.sortBy)
  if (params.sortOrder) searchParams.set('sortOrder', params.sortOrder)
  if (params.dimension) searchParams.set('dimension', params.dimension)
  if (params.source) searchParams.set('source', params.source)
  if (params.userMark !== undefined && params.userMark !== null) searchParams.set('userMark', params.userMark)
  if (params.keyword) searchParams.set('keyword', params.keyword)
  if (params.batchId) searchParams.set('batchId', params.batchId)
  const res = await fetch(`${API_BASE}/items?${searchParams}`)
  return res.json()
}

export async function fetchFeedStats(): Promise<FeedStats> {
  const res = await fetch(`${API_BASE}/stats`)
  return res.json()
}

export async function fetchFeedFilters(): Promise<{ dimensions: string[]; sources: string[] }> {
  const res = await fetch(`${API_BASE}/filters`)
  return res.json()
}

// ─── 导入 API ───

export async function importFeedResults(text: string): Promise<FeedImportResult> {
  const res = await fetch(`${API_BASE}/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error || '导入失败')
  }
  return res.json()
}

// ─── 标记 API ───

export async function markFeedItem(id: string, mark: UserMark): Promise<FeedItem> {
  const res = await fetch(`${API_BASE}/items/${id}/mark`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mark }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error || '标记失败')
  }
  return res.json()
}

export async function batchMarkFeedItems(ids: string[], mark: UserMark): Promise<{ updated: number }> {
  const res = await fetch(`${API_BASE}/items/batch-mark`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, mark }),
  })
  return res.json()
}

// ─── Prompt API ───

export async function generateSearchPrompt(): Promise<{ prompt: string; strategy: any }> {
  const res = await fetch(`${API_BASE}/generate-search-prompt`, { method: 'POST' })
  return res.json()
}

export async function generateFeedbackPrompt(): Promise<{ prompt: string; stats: any }> {
  const res = await fetch(`${API_BASE}/generate-feedback-prompt`, { method: 'POST' })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error || '生成失败')
  }
  return res.json()
}

export async function importFeedbackResult(text: string): Promise<{ strategy: SearchStrategy; changes: string[] }> {
  const res = await fetch(`${API_BASE}/import-feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error || '导入失败')
  }
  return res.json()
}

// ─── 深入研究 API（Prompt 模式） ───

/** 生成深入研究 Prompt（返回 prompt 文本供用户复制到 CodeBuddy） */
export async function generateDeepDivePrompt(feedItemId: string): Promise<{
  id: string;
  status: string;
  prompt: string;
  feedItem: { id: string; title: string };
}> {
  const res = await fetch(`${API_BASE}/deep-dive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ feedItemId }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error || '生成深入研究 Prompt 失败')
  }
  return res.json()
}

/** 获取深入研究列表 */
export async function fetchDeepDives(): Promise<any[]> {
  const res = await fetch(`${API_BASE}/deep-dives`)
  return res.json()
}

/** 获取深入研究详情 */
export async function fetchDeepDiveDetail(diveId: string): Promise<any> {
  const res = await fetch(`${API_BASE}/deep-dive/${diveId}`)
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error || '获取深入研究详情失败')
  }
  return res.json()
}

/** 获取深入研究 HTML 报告 URL */
export function getDeepDiveReportUrl(diveId: string): string {
  return `${API_BASE}/deep-dive/${diveId}/report`
}

// ─── 组合 Hooks ───

/** 策略管理 Hook */
export function useStrategy() {
  const [strategy, setStrategy] = useState<SearchStrategy | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const data = await fetchStrategy()
    setStrategy(data)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const update = useCallback(async (updates: Partial<SearchStrategy>) => {
    const updated = await saveStrategy(updates)
    setStrategy(updated)
    return updated
  }, [])

  return { strategy, loading, reload: load, update }
}

/** 信息流列表 Hook */
export function useFeedItems(initialParams: FeedQueryParams = {}) {
  const [data, setData] = useState<FeedListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [params, setParams] = useState<FeedQueryParams>(initialParams)

  const load = useCallback(async (p?: FeedQueryParams) => {
    setLoading(true)
    const queryParams = p || params
    const result = await fetchFeedItems(queryParams)
    setData(result)
    setLoading(false)
  }, [params])

  useEffect(() => { load() }, [load])

  const updateParams = useCallback((newParams: Partial<FeedQueryParams>) => {
    setParams((prev) => ({ ...prev, ...newParams }))
  }, [])

  return { data, loading, reload: load, params, updateParams }
}

/** 信息流统计 Hook */
export function useFeedStats() {
  const [stats, setStats] = useState<FeedStats | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const data = await fetchFeedStats()
    setStats(data)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  return { stats, loading, reload: load }
}

/** 筛选选项 Hook */
export function useFeedFilters() {
  const [filters, setFilters] = useState<{ dimensions: string[]; sources: string[] }>({ dimensions: [], sources: [] })

  useEffect(() => {
    fetchFeedFilters().then(setFilters)
  }, [])

  return filters
}
