import type { SentimentBreakdown } from '../types/api'

export function SentimentBar({ breakdown }: { breakdown: SentimentBreakdown }) {
  const total = breakdown.POSITIVE + breakdown.NEUTRAL + breakdown.NEGATIVE
  if (!total) return <p className="text-xs text-text-2">No sentiment data.</p>

  const pos = (breakdown.POSITIVE / total) * 100
  const neu = (breakdown.NEUTRAL / total) * 100
  const neg = (breakdown.NEGATIVE / total) * 100

  return (
    <div>
      <div
        className="mb-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={`${breakdown.POSITIVE} positive, ${breakdown.NEUTRAL} neutral, ${breakdown.NEGATIVE} negative reviews`}
      >
        <div className="rounded-full bg-success transition-[width]" style={{ width: `${pos}%` }} />
        <div className="rounded-full bg-warning transition-[width]" style={{ width: `${neu}%` }} />
        <div className="rounded-full bg-danger transition-[width]" style={{ width: `${neg}%` }} />
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-text-2">
        <Legend color="bg-success" label={`${breakdown.POSITIVE} Positive (${pos.toFixed(1)}%)`} />
        <Legend color="bg-warning" label={`${breakdown.NEUTRAL} Neutral (${neu.toFixed(1)}%)`} />
        <Legend color="bg-danger" label={`${breakdown.NEGATIVE} Negative (${neg.toFixed(1)}%)`} />
      </div>
    </div>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className={`h-2.5 w-2.5 rounded-full ${color}`} aria-hidden="true" />
      {label}
    </span>
  )
}
