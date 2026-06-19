import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { streamAsk } from './stream'
import { ApiError } from './client'

function ndjsonResponse(lines: string[], chunkBoundaries: number[] = []): Response {
  const text = lines.map((l) => l + '\n').join('')
  const bytes = new TextEncoder().encode(text)
  const boundaries = chunkBoundaries.length ? chunkBoundaries : [bytes.length]

  let offset = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.length) {
        controller.close()
        return
      }
      const next = boundaries.find((b) => b > offset) ?? bytes.length
      controller.enqueue(bytes.slice(offset, next))
      offset = next
    },
  })

  return new Response(stream, { status: 200 })
}

describe('streamAsk', () => {
  beforeEach(() => {
    window.__API_KEY__ = null
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses one event per NDJSON line', async () => {
    const res = ndjsonResponse([
      JSON.stringify({ type: 'token', text: 'Hello' }),
      JSON.stringify({ type: 'token', text: ' world' }),
      JSON.stringify({ type: 'done', answer: 'Hello world', confidence: 0.9, grounded: true, warning: null, sources: [], sentiment_breakdown: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 }, themes: {} }),
    ])
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res))

    const events = []
    for await (const evt of streamAsk(
      { business: 'Acme', location: 'N/A', query: 'hi', history: [] },
      new AbortController().signal,
    )) {
      events.push(evt)
    }

    expect(events).toHaveLength(3)
    expect(events[0]).toEqual({ type: 'token', text: 'Hello' })
    expect(events[1]).toEqual({ type: 'token', text: ' world' })
    expect(events[2].type).toBe('done')
  })

  it('reassembles a JSON line split across multiple stream chunks', async () => {
    const line = JSON.stringify({ type: 'token', text: 'split-across-chunks' })
    // force the boundary to fall in the middle of the line
    const res = ndjsonResponse([line], [Math.floor(line.length / 2)])
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res))

    const events = []
    for await (const evt of streamAsk(
      { business: 'Acme', location: 'N/A', query: 'hi', history: [] },
      new AbortController().signal,
    )) {
      events.push(evt)
    }

    expect(events).toEqual([{ type: 'token', text: 'split-across-chunks' }])
  })

  it('skips a malformed line instead of failing the whole stream', async () => {
    const res = ndjsonResponse(['not json', JSON.stringify({ type: 'token', text: 'ok' })])
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res))

    const events = []
    for await (const evt of streamAsk(
      { business: 'Acme', location: 'N/A', query: 'hi', history: [] },
      new AbortController().signal,
    )) {
      events.push(evt)
    }

    expect(events).toEqual([{ type: 'token', text: 'ok' }])
  })

  it('throws ApiError with the server detail on a non-2xx response', async () => {
    const errorRes = new Response(JSON.stringify({ detail: 'No reviews found.' }), { status: 404 })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(errorRes))

    await expect(async () => {
      const events = []
      for await (const evt of streamAsk(
        { business: 'Acme', location: 'N/A', query: 'hi', history: [] },
        new AbortController().signal,
      )) {
        events.push(evt)
      }
    }).rejects.toThrow(ApiError)
  })

  it('propagates AbortError when the signal is aborted', async () => {
    const controller = new AbortController()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        controller.abort()
        return Promise.reject(new DOMException('aborted', 'AbortError'))
      }),
    )

    await expect(async () => {
      const events = []
      for await (const evt of streamAsk(
        { business: 'Acme', location: 'N/A', query: 'hi', history: [] },
        controller.signal,
      )) {
        events.push(evt)
        // no-op
      }
    }).rejects.toMatchObject({ name: 'AbortError' })
  })
})
