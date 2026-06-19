import { useCallback, useEffect, useRef, useState } from 'react'
import { streamAsk } from '../api/stream'
import { appendMessage, historyFor, removeMessageByTs } from '../state/conversationStore'
import type { AskResult } from '../types/api'
import { useConversation } from './useConversation'

export interface StreamingMessage {
  ts: number
  text: string
}

export function useChat(business: string | null) {
  const messages = useConversation(business)
  const [streaming, setStreaming] = useState<StreamingMessage | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Switching business (or unmounting) must cancel any in-flight stream —
  // otherwise a slow response for business A can land while the user is
  // looking at business B's chat.
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      abortRef.current = null
    }
  }, [business])

  // Intentional: this effect's purpose IS resetting `streaming` to
  // synchronize it with the `business` prop (a stale in-flight bubble from
  // the previous business must not show under the new one).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStreaming(null)
  }, [business])

  const send = useCallback(
    async (query: string, options?: { appendUser?: boolean }) => {
      const appendUser = options?.appendUser ?? true
      if (!business || !query.trim()) return

      const history = historyFor(business)
      if (appendUser) {
        appendMessage(business, { role: 'user', text: query, ts: Date.now() })
      }

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setStreaming({ ts: Date.now(), text: '' })

      try {
        for await (const evt of streamAsk(
          { business, location: 'N/A', query, history },
          controller.signal,
        )) {
          if (evt.type === 'token') {
            setStreaming((prev) => (prev ? { ...prev, text: prev.text + evt.text } : prev))
          } else if (evt.type === 'done') {
            const data: AskResult = {
              answer: evt.answer,
              confidence: evt.confidence,
              grounded: evt.grounded,
              warning: evt.warning,
              sources: evt.sources,
              sentiment_breakdown: evt.sentiment_breakdown,
              themes: evt.themes,
              cached: evt.cached,
            }
            appendMessage(business, { role: 'bot', data, ts: Date.now() })
            setStreaming(null)
          } else if (evt.type === 'error') {
            appendMessage(business, { role: 'bot', error: evt.detail, ts: Date.now() })
            setStreaming(null)
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const message = err instanceof Error ? err.message : 'Something went wrong.'
        appendMessage(business, { role: 'bot', error: message, ts: Date.now() })
        setStreaming(null)
      }
    },
    [business],
  )

  const regenerate = useCallback(
    (ts: number, query: string) => {
      if (!business) return
      removeMessageByTs(business, ts)
      send(query, { appendUser: false })
    },
    [business, send],
  )

  return { messages, streaming, send, regenerate, isSending: streaming !== null }
}
