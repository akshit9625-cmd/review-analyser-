import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useFocusTrap(open, containerRef)

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="animate-fade-in fixed inset-0 z-[500] flex items-center justify-center bg-black/70 p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="glass-float animate-toast-in flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="flex flex-shrink-0 items-center justify-between border-b border-white/10 px-6 py-5">
          <h3 id={titleId} className="font-display text-lg font-bold text-text">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-text-2 transition hover:bg-white/10 hover:text-text active:scale-90"
          >
            <svg width="20" height="20" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  )
}

export function LoadingState() {
  return <p className="text-[15px] text-text-2">Loading…</p>
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-lg border border-danger/30 bg-danger/15 p-4 text-sm" role="alert">
      <p className="mb-3 text-danger">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-danger/40 px-4 py-2 text-sm font-semibold text-danger transition hover:bg-danger/10 active:scale-95"
      >
        Retry
      </button>
    </div>
  )
}
