import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { useAppState } from '../hooks/useAppState'
import type { CompareResult, CompareSide } from '../types/api'
import { ConfidenceBar } from './ConfidenceBar'
import { Field } from './Field'
import { Markdown } from './Markdown'
import { ErrorState, LoadingState, Modal } from './Modal'
import { SentimentBar } from './SentimentBar'
import { SourceList } from './SourceList'
import { ThemeChips } from './ThemeChips'

type RequestState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: CompareResult }

export function CompareModal({
  business,
  open,
  onClose,
}: {
  business: string | null
  open: boolean
  onClose: () => void
}) {
  const { state: appState } = useAppState()
  const [otherBusiness, setOtherBusiness] = useState('')
  const [query, setQuery] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [result, setResult] = useState<RequestState>({ status: 'idle' })

  // Intentional: resets the form to synchronize with the `open` prop
  // (clears stale input/results from the last time this modal was shown).
  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOtherBusiness('')
      setQuery('')
      setFieldError(null)
      setResult({ status: 'idle' })
    }
  }, [open])

  async function runCompare() {
    if (!business) return
    if (!otherBusiness.trim()) {
      setFieldError('Pick a different ingested business to compare against.')
      return
    }
    if (otherBusiness.trim() === business) {
      setFieldError('Pick a business different from the one you’re chatting with.')
      return
    }
    if (!query.trim()) {
      setFieldError('Type a question to compare both businesses on.')
      return
    }
    setFieldError(null)
    setResult({ status: 'loading' })
    try {
      const data = await api.compare({
        businesses: [business, otherBusiness.trim()],
        location: 'N/A',
        query: query.trim(),
      })
      setResult({ status: 'success', data })
    } catch (err) {
      setResult({
        status: 'error',
        message: err instanceof Error ? err.message : 'Comparison failed.',
      })
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    void runCompare()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <>
          Compare <span className="text-brand">{business}</span> against…
        </>
      }
    >
      <form onSubmit={handleSubmit} className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="Compare against" htmlFor="compare-biz-b" error={fieldError}>
              <input
                id="compare-biz-b"
                list="compare-biz-options"
                autoComplete="off"
                value={otherBusiness}
                onChange={(e) => {
                  setOtherBusiness(e.target.value)
                  setFieldError(null)
                }}
                placeholder="Pick a different ingested business"
                className="inset-field w-full rounded-lg border border-white/10 px-4 py-2.5 text-sm text-text outline-none focus-visible:border-brand-strong"
              />
              <datalist id="compare-biz-options">
                {appState.businesses
                  .filter((b) => b.name !== business)
                  .map((b) => (
                    <option key={b.name} value={b.name} />
                  ))}
              </datalist>
            </Field>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="Question" htmlFor="compare-query">
              <input
                id="compare-query"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Which has better service?"
                className="inset-field w-full rounded-lg border border-white/10 px-4 py-2.5 text-sm text-text outline-none focus-visible:border-brand-strong"
              />
            </Field>
          </div>
          <button
            type="submit"
            disabled={result.status === 'loading'}
            className="hover-glow h-[42px] rounded-lg bg-brand-strong px-6 text-sm font-semibold text-on-brand-strong transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
          >
            Compare
          </button>
        </div>
      </form>

      {result.status === 'loading' && <LoadingState />}
      {result.status === 'error' && <ErrorState message={result.message} onRetry={runCompare} />}
      {result.status === 'success' && (
        <div className="grid gap-6 sm:grid-cols-2">
          <CompareColumn side={result.data.business_a} />
          <CompareColumn side={result.data.business_b} />
        </div>
      )}
    </Modal>
  )
}

function CompareColumn({ side }: { side: CompareSide }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="glass rounded-lg">
        <div className="border-b border-white/10 px-4 py-2.5 text-sm font-bold text-brand">
          {side.name}
        </div>
        <div className="px-4 py-3">
          <Markdown text={side.answer} />
          <ConfidenceBar confidence={side.confidence} warning={side.warning} />
        </div>
      </div>
      <CompareSection title="Sentiment">
        <SentimentBar breakdown={side.sentiment_breakdown} />
      </CompareSection>
      <CompareSection title="Themes">
        <ThemeChips themes={side.themes} />
      </CompareSection>
      <CompareSection title="Sources">
        <SourceList sources={side.sources} />
      </CompareSection>
    </div>
  )
}

function CompareSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="glass rounded-lg">
      <div className="border-b border-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-text-2">
        {title}
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}
