import { Avatar } from './Avatar'
import { Markdown } from './Markdown'
import { TypingDots } from './TypingDots'

export function StreamingBubble({ text }: { text: string }) {
  // Deliberately not aria-live here — the text mutates on every token, and
  // a live region would force screen readers to try to announce each
  // fragment as it arrives. ChatMessages announces the finished answer
  // once, after streaming completes, instead.
  return (
    <div className="animate-message-in mx-auto flex w-full max-w-[1200px] items-start gap-3">
      <Avatar kind="bot" thinking />
      <div className="glass-bubble-bot w-full max-w-[680px] rounded-2xl p-5">
        {text ? (
          <div className="streaming-cursor">
            <Markdown text={text} />
          </div>
        ) : (
          <TypingDots />
        )}
      </div>
    </div>
  )
}
