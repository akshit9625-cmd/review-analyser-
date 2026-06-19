import type { Sentiment } from '../types/api'

// Spec: "Sentiment Chips: high-saturation backgrounds and high-contrast
// white text." The vivid display colors (success/warning/danger) are too
// light for white text to clear WCAG AA, so badges use the deeper -strong
// variants as solid fills instead — same hue family, still high-chroma.
const styles: Record<Sentiment, string> = {
  POSITIVE: 'bg-success-strong text-white',
  NEGATIVE: 'bg-danger-strong text-white',
  NEUTRAL: 'bg-warning-strong text-white',
  'N/A': 'bg-surface-3 text-text-3',
}

export function SentimentBadge({ sentiment }: { sentiment: Sentiment | string }) {
  const key = (sentiment in styles ? sentiment : 'N/A') as Sentiment
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide ${styles[key]}`}
    >
      {sentiment}
    </span>
  )
}

export function RatingStars({ rating }: { rating: number }) {
  const rounded = Math.round(rating)
  return (
    <span className="text-sm text-warning" aria-label={`${rating} out of 5 stars`}>
      {'★'.repeat(rounded)}
      {'☆'.repeat(5 - rounded)}
    </span>
  )
}
