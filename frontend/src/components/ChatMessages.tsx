import { useEffect, useRef, useState } from 'react'
import type { ChatMessage } from '../state/conversationStore'
import type { StreamingMessage } from '../hooks/useChat'
import { MessageBubble } from './MessageBubble'
import { StreamingBubble } from './StreamingBubble'

const EXAMPLE_QUESTIONS = [
  'What do customers complain about most?',
  'Is this worth buying?',
  'How is the build quality?',
  'Would customers recommend this?',
]

function precedingUserText(messages: ChatMessage[], index: number): string | null {
  for (let i = index - 1; i >= 0; i--) {
    const msg = messages[i]
    if (msg.role === 'user') return msg.text
  }
  return null
}

export function ChatMessages({
  business,
  messages,
  streaming,
  onAsk,
  onRegenerate,
}: {
  business: string | null
  messages: ChatMessage[]
  streaming: StreamingMessage | null
  onAsk: (text: string) => void
  onRegenerate: (ts: number, query: string) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [announcement, setAnnouncement] = useState('')
  const prevCount = useRef(messages.length)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, streaming?.text])

  // Announce only the finished answer, once — not every token. Intentional
  // synchronous setState: it's deriving an a11y announcement from a change
  // in `messages`, not responding to an external system.
  useEffect(() => {
    if (messages.length > prevCount.current) {
      const newest = messages[messages.length - 1]
      if (newest.role === 'bot') {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAnnouncement('error' in newest ? `Error: ${newest.error}` : newest.data.answer)
      }
    }
    prevCount.current = messages.length
  }, [messages])

  if (!business) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          title="Chat with your review data"
          description='Pick a business from the left, or ingest a new one, then ask questions about what customers are saying.'
        />
      </div>
    )
  }

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-8 sm:px-8">
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {!messages.length && !streaming ? (
        <div className="flex h-full items-center justify-center">
          <EmptyState
            title={`Ask about ${business}`}
            description="Try one of these to get started, or type your own question below."
            actions={
              <div className="flex flex-wrap justify-center gap-2.5">
                {EXAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onAsk(q)}
                    className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-text-2 transition hover:scale-105 hover:border-brand/40 hover:text-brand active:scale-95"
                  >
                    {q}
                  </button>
                ))}
              </div>
            }
          />
        </div>
      ) : (
        <div className="mx-auto flex max-w-[1200px] flex-col gap-5">
          {messages.map((msg, i) => (
            <MessageBubble
              key={msg.ts}
              message={msg}
              precedingQuery={msg.role === 'bot' ? precedingUserText(messages, i) : null}
              onRegenerate={onRegenerate}
            />
          ))}
          {streaming && <StreamingBubble text={streaming.text} />}
        </div>
      )}
    </div>
  )
}

function EmptyState({
  title,
  description,
  actions,
}: {
  title: string
  description: string
  actions?: React.ReactNode
}) {
  return (
    <div className="animate-message-in flex max-w-md flex-col items-center gap-3 text-center text-text-2">
      <div className="glow-brand animate-breathe mb-1 flex h-20 w-20 items-center justify-center rounded-full border border-white/15 bg-white/5">
        <svg width="38" height="38" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="12" stroke="#b8c3ff" strokeWidth="1.6" />
          <path d="M9 14h10M14 9v10" stroke="#b8c3ff" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </div>
      <h2 className="font-display text-xl font-bold text-text">{title}</h2>
      <p className="text-[15px] leading-relaxed">{description}</p>
      {actions}
    </div>
  )
}
