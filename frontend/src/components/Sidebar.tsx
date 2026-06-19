import { useEffect, useRef, useState } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { ConversationList } from './ConversationList'
import { IngestPanel } from './IngestPanel'

export function Sidebar({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [showIngest, setShowIngest] = useState(false)
  const asideRef = useRef<HTMLElement>(null)

  // On desktop the sidebar is permanently visible and isOpen never becomes
  // true (the toggle button that sets it is hidden above the lg breakpoint),
  // so gating the trap on isOpen alone correctly limits it to the mobile
  // overlay-drawer case without needing a media query check here.
  useFocusTrap(isOpen, asideRef)

  useEffect(() => {
    if (!isOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        ref={asideRef}
        className={
          'fixed inset-y-0 left-0 z-40 flex w-[280px] flex-shrink-0 flex-col gap-5 overflow-y-auto border-r border-white/10 bg-sidebar p-5 transition-transform duration-200 lg:static lg:translate-x-0 ' +
          (isOpen ? 'translate-x-0' : '-translate-x-full')
        }
        aria-label="Conversations"
      >
        <div className="flex items-center justify-between gap-2 px-0.5 pb-1">
          <div className="flex items-center gap-3">
            <svg width="26" height="26" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="9" stroke="#b8c3ff" strokeWidth="1.5" />
              <path d="M6 10h8M10 6v8" stroke="#b8c3ff" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="font-display text-lg font-bold tracking-tight text-text">
              Review<span className="text-brand">Analyzer</span>
            </span>
            <span
              className="pulse-dot h-2 w-2 rounded-full bg-success glow-success"
              title="Connected"
              aria-hidden="true"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-text-2 transition hover:bg-white/10 active:scale-90 lg:hidden"
            aria-label="Close conversation list"
          >
            <svg width="20" height="20" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowIngest((v) => !v)}
          aria-expanded={showIngest}
          className="hover-glow flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 py-3.5 text-[15px] font-semibold text-text transition hover:border-brand/40 active:scale-[.98]"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
            className={'transition-transform duration-200 ' + (showIngest ? 'rotate-45' : '')}
          >
            <path d="M9 2v14M2 9h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          New business
        </button>

        {showIngest && (
          <div className="animate-panel-in">
            <IngestPanel onDone={() => setShowIngest(false)} />
          </div>
        )}

        <div className="mono-label px-0.5 text-[11px] text-text-3">Conversations</div>
        <ConversationList onSelect={onClose} />
      </aside>
    </>
  )
}
