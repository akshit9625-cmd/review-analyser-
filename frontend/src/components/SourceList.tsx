import type { SourceReview } from '../types/api'
import { RatingStars, SentimentBadge } from './SentimentBadge'

export function SourceList({ sources }: { sources: SourceReview[] }) {
  if (!sources.length) return <p className="text-xs text-text-2">No sources.</p>

  return (
    <ul className="flex flex-col gap-2.5">
      {sources.map((s) => (
        <li key={s.review_id} className="glass flex items-start gap-4 rounded-lg p-4">
          <div className="flex w-16 flex-shrink-0 flex-col items-center gap-2">
            <RatingStars rating={s.rating} />
            <SentimentBadge sentiment={s.sentiment} />
          </div>
          <p className="flex-1 text-sm leading-relaxed text-text-2">{s.text}</p>
        </li>
      ))}
    </ul>
  )
}
