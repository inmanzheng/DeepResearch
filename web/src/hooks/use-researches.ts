import { useState, useEffect, useCallback } from 'react'
import type { ResearchTask, ResearchDetail, ResearchConfig, SearchResultItem, SearchDimension, SearchSource, SourceMeta, ScheduleInterval, ScheduleConfig, PromptPackage, PromptStage } from '@/types'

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

/** 创建研究（精简参数，只需主题/目的/角色 + 可选定时循环 + 可选自定义平台） */
export async function createResearch(params: {
  topic: string
  purpose?: string
  role?: string
  customSources?: SearchSource[]
  schedule?: {
    enabled: boolean
    interval: ScheduleInterval
  }
}): Promise<{ taskId: string; schedule?: ScheduleConfig }> {
  const res = await fetch(API_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '创建研究失败')
  return data.data
}

/** 获取搜索结果列表 */
export async function fetchSearchResults(taskId: string): Promise<SearchResultItem[]> {
  const res = await fetch(`${API_BASE}/${taskId}/search-results`)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '获取搜索结果失败')
  return data.data
}

/** 提交用户选择，触发深入研究 */
export async function submitSelection(
  taskId: string,
  selectedIds: string[]
): Promise<void> {
  const res = await fetch(`${API_BASE}/${taskId}/select`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selectedIds }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '提交选择失败')
}

/** 重试失败的阶段 */
export async function retryPhase(taskId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/${taskId}/retry`, { method: 'POST' })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || '重试失败')
  }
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

/** 启用/更新定时循环 */
export async function enableResearchSchedule(
  id: string,
  interval: ScheduleInterval
): Promise<ScheduleConfig> {
  const res = await fetch(`${API_BASE}/${id}/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ interval }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '启用定时循环失败')
  return data.data.schedule
}

/** 停用定时循环 */
export async function disableResearchSchedule(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/${id}/schedule`, { method: 'DELETE' })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || '停用定时循环失败')
  }
}

/** 暂停定时循环 */
export async function pauseResearchSchedule(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/${id}/schedule/pause`, { method: 'POST' })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || '暂停定时循环失败')
  }
}

/** 恢复定时循环 */
export async function resumeResearchSchedule(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/${id}/schedule/resume`, { method: 'POST' })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || '恢复定时循环失败')
  }
}

// ─── 搜索方向 API ───

/** 获取 AI 生成的搜索方向 */
export async function fetchDirections(taskId: string): Promise<SearchDimension[]> {
  const res = await fetch(`${API_BASE}/${taskId}/directions`)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '获取搜索方向失败')
  return data.data
}

/** 确认/编辑搜索方向并启动搜索 */
export async function confirmDirections(
  taskId: string,
  params: {
    dimensions: SearchDimension[]
    userNotes?: string
    customSources?: SearchSource[]
  }
): Promise<void> {
  const res = await fetch(`${API_BASE}/${taskId}/directions/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '确认搜索方向失败')
}

/** 获取所有可用搜索平台列表 */
export async function fetchSourcesList(): Promise<SourceMeta[]> {
  const res = await fetch(`${API_BASE}/sources`)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '获取平台列表失败')
  return data.data
}

// ─── Prompt 模式 API ───

/** 获取当前阶段的 Prompt（页面刷新后恢复用） */
export async function fetchCurrentPrompt(taskId: string): Promise<PromptPackage | null> {
  const res = await fetch(`${API_BASE}/${taskId}/current-prompt`)
  if (!res.ok) return null
  const data = await res.json()
  return data.data?.prompt || null
}

/** 创建 Prompt 模式研究任务 — 返回 taskId + decompose Prompt */
export async function createPromptResearch(params: {
  topic: string
  purpose?: string
  role?: string
}): Promise<{ taskId: string; prompt: PromptPackage }> {
  const res = await fetch(`${API_BASE}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '创建 Prompt 模式研究失败')
  return data.data
}

/** 导入方向分解结果 */
export async function importDecomposeResult(
  taskId: string,
  result: string
): Promise<{ success: boolean; error?: string; warnings?: string[] }> {
  const res = await fetch(`${API_BASE}/${taskId}/import-decompose`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ result }),
  })
  const data = await res.json()
  if (!res.ok) return { success: false, error: data.error || '导入失败', warnings: data.warnings }
  return { success: true, warnings: data.warnings }
}

/** 生成搜索执行 Prompt */
export async function generateSearchPrompt(
  taskId: string,
  dimensions: SearchDimension[],
  customSources?: SearchSource[]
): Promise<{ prompt: PromptPackage }> {
  const res = await fetch(`${API_BASE}/${taskId}/generate-search-prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dimensions, customSources }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '生成搜索 Prompt 失败')
  return data.data
}

/** 导入搜索结果 */
export async function importSearchResult(
  taskId: string,
  result: string
): Promise<{ success: boolean; error?: string; warnings?: string[] }> {
  const res = await fetch(`${API_BASE}/${taskId}/import-search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ result }),
  })
  const data = await res.json()
  if (!res.ok) return { success: false, error: data.error || '导入失败', warnings: data.warnings }
  return { success: true, warnings: data.warnings }
}

/** 生成深入研究 Prompt */
export async function generateDeepDivePrompt(
  taskId: string,
  selectedIds: string[]
): Promise<{ prompt: PromptPackage }> {
  const res = await fetch(`${API_BASE}/${taskId}/generate-deepdive-prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selectedIds }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '生成深入研究 Prompt 失败')
  return data.data
}

/** 导入深入研究结果 */
export async function importDeepDiveResult(
  taskId: string,
  result: string
): Promise<{ success: boolean; error?: string; warnings?: string[] }> {
  const res = await fetch(`${API_BASE}/${taskId}/import-deepdive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ result }),
  })
  const data = await res.json()
  if (!res.ok) return { success: false, error: data.error || '导入失败', warnings: data.warnings }
  return { success: true, warnings: data.warnings }
}

/** 生成报告 Prompt */
export async function generateReportPrompt(
  taskId: string
): Promise<{ prompt: PromptPackage }> {
  const res = await fetch(`${API_BASE}/${taskId}/generate-report-prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '生成报告 Prompt 失败')
  return data.data
}

/** 导入报告结果 */
export async function importReportResult(
  taskId: string,
  result: string
): Promise<{ success: boolean; error?: string; warnings?: string[] }> {
  const res = await fetch(`${API_BASE}/${taskId}/import-report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ result }),
  })
  const data = await res.json()
  if (!res.ok) return { success: false, error: data.error || '导入失败', warnings: data.warnings }
  return { success: true, warnings: data.warnings }
}

/** 生成反馈微调 Prompt */
export async function generateFeedbackPrompt(
  taskId: string,
  feedback: string,
  dimensions?: SearchDimension[]
): Promise<{ prompt: PromptPackage }> {
  const res = await fetch(`${API_BASE}/${taskId}/generate-feedback-prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ feedback, dimensions }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '生成反馈 Prompt 失败')
  return data.data
}
