import { useId, useState } from 'react'
import type { ChatMessage } from '../state/conversationStore'
import type { SentimentBreakdown, SourceReview, Themes } from '../types/api'
import { formatTime } from '../utils/format'
import { Avatar } from './Avatar'
import { ConfidenceBar } from './ConfidenceBar'
import { Markdown } from './Markdown'
import { SentimentBar } from './SentimentBar'
import { SourceList } from './SourceList'
import { ThemeChips } from './ThemeChips'
import { useToast } from '../hooks/useToast'

export function MessageBubble({
  message,
  precedingQuery,
  onRegenerate,
}: {
  message: ChatMessage
  precedingQuery: string | null
  onRegenerate: (ts: number, query: string) => void
}) {
  if (message.role === 'user') {
    return (
      <div className="animate-message-in mx-auto flex w-full max-w-[1200px] items-start justify-end gap-3">
        <div className="flex max-w-[560px] flex-col items-end gap-1.5">
          <div className="glass-bubble-user rounded-2xl px-5 py-3 text-[15px] leading-relaxed text-text">
            {message.text}
          </div>
          <span className="font-mono px-1 text-xs text-text-3">{formatTime(message.ts)}</span>
        </div>
        <Avatar kind="user" />
      </div>
    )
  }

  if ('error' in message) {
    return (
      <div className="animate-message-in mx-auto flex w-full max-w-[1200px] items-start gap-3">
        <Avatar kind="bot" />
        <div className="w-full max-w-[680px] rounded-2xl border border-danger/35 bg-danger/15 p-5">
          <p className="text-[15px] text-danger" role="alert">
            ⚠ {message.error}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="animate-message-in mx-auto flex w-full max-w-[1200px] items-start gap-3">
      <Avatar kind="bot" />
      <div className="flex w-full max-w-[680px] flex-col items-start gap-1.5">
        <BotAnswerCard
          answer={message.data.answer}
          confidence={message.data.confidence}
          warning={message.data.warning}
          cached={message.data.cached}
          sources={message.data.sources}
          sentimentBreakdown={message.data.sentiment_breakdown}
          themes={message.data.themes}
          onCopy={message.data.answer}
          onRegenerate={
            precedingQuery ? () => onRegenerate(message.ts, precedingQuery) : undefined
          }
        />
        <span className="font-mono px-1 text-xs text-text-3">{formatTime(message.ts)}</span>
      </div>
    </div>
  )
}

interface BotAnswerCardProps {
  answer: string
  confidence: number
  warning: string | null
  cached?: boolean
  sources: SourceReview[]
  sentimentBreakdown: SentimentBreakdown
  themes: Themes
  onCopy: string
  onRegenerate?: () => void
}

function BotAnswerCard({
  answer,
  confidence,
  warning,
  cached,
  sources,
  sentimentBreakdown,
  themes,
  onCopy,
  onRegenerate,
}: BotAnswerCardProps) {
  const [openSection, setOpenSection] = useState<'sources' | 'insights' | null>(null)
  const { showToast } = useToast()
  const sourcesId = useId()
  const insightsId = useId()

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(onCopy)
      showToast('Copied to clipboard', 'success')
    } catch {
      showToast('Could not copy — your browser blocked clipboard access.')
    }
  }

  return (
    <div className="glass-bubble-bot w-full rounded-2xl p-5 transition-shadow hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]">
      <Markdown text={answer} />
      <ConfidenceBar confidence={confidence} warning={warning} />
      {cached && <div className="font-mono mt-2 text-xs text-text-3">⚡ cached response</div>}

      <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
        <ToggleButton
          label={`Sources (${sources.length})`}
          active={openSection === 'sources'}
          onClick={() => setOpenSection((s) => (s === 'sources' ? null : 'sources'))}
          controls={sourcesId}
        />
        <ToggleButton
          label="Sentiment & Themes"
          active={openSection === 'insights'}
          onClick={() => setOpenSection((s) => (s === 'insights' ? null : 'insights'))}
          controls={insightsId}
        />
        <span className="flex-1" />
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy answer"
          className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-text-3 transition hover:bg-white/10 hover:text-brand active:scale-90"
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
            <path d="M3.5 10.5h-1A1 1 0 0 1 1.5 9.5v-7a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v1" stroke="currentColor" strokeWidth="1.3" />
          </svg>
          Copy
        </button>
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            aria-label="Regenerate answer"
            className="group flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-text-3 transition hover:bg-white/10 hover:text-brand active:scale-90"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="transition-transform duration-300 group-hover:-rotate-180"
            >
              <path
                d="M13.5 8a5.5 5.5 0 1 1-1.6-3.87M13.5 2.5v3h-3"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Regenerate
          </button>
        )}
      </div>

      {openSection === 'sources' && (
        <div id={sourcesId} className="animate-panel-in mt-4 border-t border-white/10 pt-4">
          <SourceList sources={sources} />
        </div>
      )}
      {openSection === 'insights' && (
        <div id={insightsId} className="animate-panel-in mt-4 border-t border-white/10 pt-4">
          <SentimentBar breakdown={sentimentBreakdown} />
          <ThemeChips themes={themes} />
        </div>
      )}
    </div>
  )
}

function ToggleButton({
  label,
  active,
  onClick,
  controls,
}: {
  label: string
  active: boolean
  onClick: () => void
  controls: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={active}
      aria-controls={controls}
      className={
        'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ' +
        (active
          ? 'border-brand bg-brand/15 text-brand'
          : 'border-white/15 bg-white/5 text-text-2 hover:border-brand/40 hover:text-brand')
      }
    >
      {label}
    </button>
  )
}
