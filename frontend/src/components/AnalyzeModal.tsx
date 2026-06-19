import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { AnalyzeResult } from '../types/api'
import { ErrorState, LoadingState, Modal } from './Modal'
import { RatingStars, SentimentBadge } from './SentimentBadge'
import { SentimentBar } from './SentimentBar'
import { StatCard } from './StatCard'
import { ThemeChips } from './ThemeChips'

type RequestState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: AnalyzeResult }

export function AnalyzeModal({
  business,
  open,
  onClose,
}: {
  business: string | null
  open: boolean
  onClose: () => void
}) {
  const [state, setState] = useState<RequestState>({ status: 'idle' })
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    if (!open || !business) return
    const controller = new AbortController()
    // Standard fetch-on-open effect (react.dev/learn/synchronizing-with-effects#fetching-data):
    // set loading synchronously, then resolve to success/error.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: 'loading' })
    api
      .analyze({ business, location: 'N/A' }, controller.signal)
      .then((data) => setState({ status: 'success', data }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Failed to analyze.',
        })
      })
    return () => controller.abort()
  }, [open, business, retryKey])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <>
          Analyze <span className="text-brand">{business}</span>
        </>
      }
    >
      {state.status === 'loading' && <LoadingState />}
      {state.status === 'error' && (
        <ErrorState message={state.message} onRetry={() => setRetryKey((k) => k + 1)} />
      )}
      {state.status === 'success' && <AnalyzeContent data={state.data} />}
    </Modal>
  )
}

function AnalyzeContent({ data }: { data: AnalyzeResult }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-6">
        <StatCard value={data.total} label="Total Reviews" />
        <StatCard value={data.sentiment_breakdown.POSITIVE} label="Positive" color="text-success" />
        <StatCard value={data.sentiment_breakdown.NEUTRAL} label="Neutral" color="text-warning" />
        <StatCard value={data.sentiment_breakdown.NEGATIVE} label="Negative" color="text-danger" />
      </div>

      <Section title="Sentiment Breakdown">
        <SentimentBar breakdown={data.sentiment_breakdown} />
      </Section>

      <Section title="Theme Clusters">
        <ThemeChips themes={data.themes} />
      </Section>

      <Section title="All Reviews" trailing={`${data.total} total`}>
        <ul className="flex max-h-[360px] flex-col gap-2 overflow-y-auto">
          {data.reviews.map((r, i) => (
            <li key={i} className="glass flex gap-3 rounded-md px-3 py-2.5">
              <div className="flex w-24 flex-shrink-0 flex-col gap-1">
                <span className="text-xs font-semibold text-text">{r.author}</span>
                <RatingStars rating={r.rating} />
                <SentimentBadge sentiment={r.sentiment} />
              </div>
              <p className="flex-1 text-xs leading-relaxed text-text-2">{r.text}</p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}

function Section({
  title,
  trailing,
  children,
}: {
  title: string
  trailing?: string
  children: React.ReactNode
}) {
  return (
    <div className="glass rounded-lg">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <span className="text-[11px] font-bold uppercase tracking-wide text-text-2">{title}</span>
        {trailing && <span className="font-mono text-[11px] text-text-3">{trailing}</span>}
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}
