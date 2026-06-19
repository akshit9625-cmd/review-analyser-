import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import { useAppState } from '../hooks/useAppState'
import { useToast } from '../hooks/useToast'
import type { Business } from '../types/api'
import { Field } from './Field'

export function IngestPanel({ onDone }: { onDone: () => void }) {
  const { refreshBusinesses, selectBusiness } = useAppState()
  const { showToast } = useToast()

  const [mode, setMode] = useState<'file' | 'live'>('live')

  const [files, setFiles] = useState<string[]>([])
  const [file, setFile] = useState('')
  const [suggestions, setSuggestions] = useState<Business[]>([])
  const [business, setBusiness] = useState('')
  const [limit, setLimit] = useState(100)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [liveQuery, setLiveQuery] = useState('')
  const [liveLimit, setLiveLimit] = useState(100)
  const [liveError, setLiveError] = useState<string | null>(null)
  const [liveSubmitting, setLiveSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    api
      .listCsvFiles()
      .then(({ files }) => {
        if (!active) return
        setFiles(files)
        setFile(files.includes('amazon_reviews.csv') ? 'amazon_reviews.csv' : files[0] ?? '')
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!file) {
      // Synchronizing suggestions with the `file` prop, not setting state
      // from an event — there's no fetch to run for an empty selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSuggestions([])
      return
    }
    let active = true
    api
      .listCsvBusinesses(file)
      .then(({ businesses }) => {
        if (active) setSuggestions(businesses)
      })
      .catch(() => {
        if (active) setSuggestions([])
      })
    return () => {
      active = false
    }
  }, [file])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!business.trim()) {
      setError('Pick a business name, or type one from the suggestions below.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const result = await api.ingest({
        business: business.trim(),
        location: 'N/A',
        limit,
        file: file || null,
      })
      showToast(`${result.count} reviews ingested for ${result.business}`, 'success')
      setBusiness('')
      await refreshBusinesses()
      selectBusiness(result.business)
      onDone()
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ingest failed. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLiveSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!liveQuery.trim()) {
      setLiveError('Type a game name to fetch live reviews for.')
      return
    }
    setLiveError(null)
    setLiveSubmitting(true)
    try {
      const result = await api.ingestLive({ query: liveQuery.trim(), limit: liveLimit })
      showToast(`${result.count} live reviews fetched for ${result.business}`, 'success')
      setLiveQuery('')
      await refreshBusinesses()
      selectBusiness(result.business)
      onDone()
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Live fetch failed. Try again.')
    } finally {
      setLiveSubmitting(false)
    }
  }

  const inputClass =
    'inset-field w-full rounded-lg border border-white/10 px-3.5 py-2.5 text-sm text-text outline-none transition placeholder:text-text-3 focus-visible:border-brand-strong'

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex gap-1.5 rounded-full border border-white/10 bg-white/5 p-1" role="tablist">
        <ModeTab label="Live: Steam game" active={mode === 'live'} onClick={() => setMode('live')} />
        <ModeTab label="From file" active={mode === 'file'} onClick={() => setMode('file')} />
      </div>

      {mode === 'live' ? (
        <form
          onSubmit={handleLiveSubmit}
          className="glass flex flex-col gap-3.5 rounded-xl p-4"
          aria-label="Fetch live reviews for a Steam game"
        >
          <p className="text-xs leading-relaxed text-text-3">
            Type any game name — we look it up on Steam and pull real, live reviews for it.
            No file or pre-loaded data needed.
          </p>
          <Field label="Game name" htmlFor="live-query" error={liveError}>
            <input
              id="live-query"
              autoComplete="off"
              value={liveQuery}
              onChange={(e) => {
                setLiveQuery(e.target.value)
                setLiveError(null)
              }}
              placeholder="e.g. Half-Life 2, Stardew Valley, Hollow Knight"
              className={`${inputClass} ${liveError ? 'border-danger' : ''}`}
            />
          </Field>
          <Field label="Limit" hint="max 500" htmlFor="live-limit">
            <input
              id="live-limit"
              type="number"
              min={1}
              max={500}
              value={liveLimit}
              onChange={(e) =>
                setLiveLimit(Math.min(500, Math.max(1, Number(e.target.value) || 100)))
              }
              className={inputClass}
            />
          </Field>
          <button
            type="submit"
            disabled={liveSubmitting}
            className="hover-glow w-full rounded-lg bg-brand-strong py-3 text-[15px] font-semibold text-on-brand-strong transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
          >
            {liveSubmitting ? 'Fetching live reviews…' : 'Fetch & start chat'}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="glass flex flex-col gap-3.5 rounded-xl p-4"
          aria-label="Ingest a new business"
        >
          <Field label="Source file" htmlFor="ingest-file">
            <select
              id="ingest-file"
              value={file}
              onChange={(e) => setFile(e.target.value)}
              className={`${inputClass} cursor-pointer`}
            >
              {files.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Business name" htmlFor="ingest-business" error={error}>
            <input
              id="ingest-business"
              list="ingest-biz-suggestions"
              autoComplete="off"
              value={business}
              onChange={(e) => {
                setBusiness(e.target.value)
                setError(null)
              }}
              placeholder="Pick a suggestion below"
              className={`${inputClass} ${error ? 'border-danger' : ''}`}
            />
            <datalist id="ingest-biz-suggestions">
              {suggestions.map((b) => (
                <option key={b.name} value={b.name} />
              ))}
            </datalist>
          </Field>

          {suggestions.length > 0 && (
            <div>
              <p className="mb-2 text-xs text-text-3">
                {suggestions.length} businesses in this file:
              </p>
              <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
                {suggestions.slice(0, 20).map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    onClick={() => {
                      setBusiness(b.name)
                      setError(null)
                    }}
                    className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1.5 pl-3.5 pr-2 text-xs text-text transition hover:scale-105 hover:border-brand/40 hover:bg-white/10 active:scale-95"
                  >
                    <span className="max-w-[180px] truncate">{b.name}</span>
                    <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand">
                      {b.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Field label="Limit" hint="max 500" htmlFor="ingest-limit">
            <input
              id="ingest-limit"
              type="number"
              min={1}
              max={500}
              value={limit}
              onChange={(e) => setLimit(Math.min(500, Math.max(1, Number(e.target.value) || 100)))}
              className={inputClass}
            />
          </Field>

          <button
            type="submit"
            disabled={submitting}
            className="hover-glow w-full rounded-lg bg-brand-strong py-3 text-[15px] font-semibold text-on-brand-strong transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
          >
            {submitting ? 'Ingesting…' : 'Ingest & start chat'}
          </button>
        </form>
      )}
    </div>
  )
}

function ModeTab({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        'flex-1 rounded-full px-3 py-2 text-xs font-semibold transition ' +
        (active ? 'bg-brand-strong text-on-brand-strong' : 'text-text-2 hover:text-text')
      }
    >
      {label}
    </button>
  )
}
