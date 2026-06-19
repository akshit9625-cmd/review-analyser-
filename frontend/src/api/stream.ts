import type { ChatTurn, StreamEvent } from '../types/api'
import { ApiError } from './client'

export interface StreamAskInput {
  business: string
  location: string
  query: string
  history: ChatTurn[]
}

/**
 * Streams POST /api/ask/stream as newline-delimited JSON, yielding one
 * StreamEvent per line as it arrives. Supports cancellation via AbortSignal
 * (e.g. the user switches business mid-answer) — the reader is released
 * either way so we don't leak an open connection.
 */
export async function* streamAsk(
  input: StreamAskInput,
  signal: AbortSignal,
): AsyncGenerator<StreamEvent> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (window.__API_KEY__) headers['X-API-Key'] = window.__API_KEY__

  let res: Response
  try {
    res = await fetch('/api/ask/stream', {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError('Network error — is the server reachable?', 0)
  }

  if (!res.ok || !res.body) {
    let detail = `HTTP ${res.status}`
    try {
      const data = await res.json()
      if (data?.detail) detail = data.detail
    } catch {
      // ignore — keep generic detail
    }
    throw new ApiError(detail, res.status)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })

      let idx: number
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim()
        buf = buf.slice(idx + 1)
        if (!line) continue
        try {
          yield JSON.parse(line) as StreamEvent
        } catch {
          // skip a malformed line rather than killing the whole stream
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}
