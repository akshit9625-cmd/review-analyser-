import { useEffect, useRef, useState } from 'react'

export function ChatInput({
  disabled,
  isSending,
  onSend,
}: {
  disabled: boolean
  isSending: boolean
  onSend: (text: string) => void
}) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  function submit() {
    const text = value.trim()
    if (!text) return
    setValue('')
    onSend(text)
  }

  return (
    <form
      className="mx-auto flex w-full max-w-[1200px] gap-3 border-t border-white/10 px-6 py-6 sm:px-8"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <label htmlFor="chat-input" className="sr-only">
        Message
      </label>
      <textarea
        id="chat-input"
        ref={textareaRef}
        rows={1}
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={disabled ? 'Select a business to start chatting…' : 'Ask about these reviews…'}
        className="inset-field max-h-40 flex-1 resize-none rounded-lg border border-white/10 px-5 py-3.5 text-[15px] text-text outline-none transition placeholder:text-text-3 focus-visible:border-brand-strong focus-visible:shadow-[0_0_0_3px_rgba(46,91,255,.25)] disabled:cursor-not-allowed disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={disabled || isSending || !value.trim()}
        className="hover-glow flex h-auto items-center justify-center gap-1.5 rounded-lg bg-brand-strong px-6 text-[15px] font-semibold text-on-brand-strong transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100"
      >
        Send
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </form>
  )
}
