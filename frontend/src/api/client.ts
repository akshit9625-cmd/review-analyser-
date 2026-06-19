import type {
  AnalyzeResult,
  Business,
  CompareResult,
  IngestResponse,
} from '../types/api'

declare global {
  interface Window {
    __API_KEY__: string | null
  }
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function authHeaders(hasBody: boolean): HeadersInit {
  const headers: Record<string, string> = {}
  if (window.__API_KEY__) headers['X-API-Key'] = window.__API_KEY__
  if (hasBody) headers['Content-Type'] = 'application/json'
  return headers
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, init)
  } catch {
    throw new ApiError('Network error — is the server reachable?', 0)
  }

  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    // non-JSON body; fall through and use status text
  }

  if (!res.ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : `HTTP ${res.status}`
    throw new ApiError(detail, res.status)
  }
  return data as T
}

function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  return request<T>(path, { method: 'GET', headers: authHeaders(false), signal })
}

function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(body),
    signal,
  })
}

export const api = {
  health: () => get<{ status: string; version: string }>('/api/health'),

  listBusinesses: (signal?: AbortSignal) =>
    get<{ businesses: Business[] }>('/api/businesses', signal),

  listCsvFiles: (signal?: AbortSignal) =>
    get<{ files: string[] }>('/api/csv-files', signal),

  listCsvBusinesses: (file: string, signal?: AbortSignal) =>
    get<{ businesses: Business[] }>(
      `/api/csv-businesses?file=${encodeURIComponent(file)}`,
      signal,
    ),

  ingest: (input: {
    business: string
    location: string
    limit: number
    file: string | null
  }) => post<IngestResponse>('/api/ingest', input),

  ingestLive: (input: { query: string; limit: number }) =>
    post<IngestResponse>('/api/ingest/live', input),

  analyze: (input: { business: string; location: string }, signal?: AbortSignal) =>
    post<AnalyzeResult>('/api/analyze', input, signal),

  compare: (
    input: { businesses: [string, string]; location: string; query: string },
    signal?: AbortSignal,
  ) => post<CompareResult>('/api/compare', input, signal),
}
