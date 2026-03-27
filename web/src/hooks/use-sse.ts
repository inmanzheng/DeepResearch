import { useState, useEffect, useCallback, useRef } from 'react'
import type { ProgressEvent } from '@/types'

export function useSSE(taskId: string | undefined, enabled: boolean = true) {
  const [events, setEvents] = useState<ProgressEvent[]>([])
  const [connected, setConnected] = useState(false)
  const [latestEvent, setLatestEvent] = useState<ProgressEvent | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)

  const connect = useCallback(() => {
    if (!taskId || !enabled) return

    const es = new EventSource(`/api/researches/${taskId}/progress`)
    eventSourceRef.current = es

    es.onmessage = (event) => {
      const parsed = JSON.parse(event.data) as ProgressEvent
      setLatestEvent(parsed)
      setEvents((prev) => [...prev, parsed])

      if (parsed.type === 'connected') {
        setConnected(true)
      }

      // 只有停止或出错时关闭 SSE
      // paused 不关闭，因为还可以 resume
      if (parsed.type === 'stopped' || parsed.type === 'error') {
        es.close()
        setConnected(false)
      }
    }

    es.onerror = () => {
      setConnected(false)
      es.close()
    }
  }, [taskId, enabled])

  useEffect(() => {
    connect()
    return () => {
      eventSourceRef.current?.close()
    }
  }, [connect])

  return { events, connected, latestEvent }
}
