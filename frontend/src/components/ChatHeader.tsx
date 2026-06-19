export function ChatHeader({
  business,
  count,
  onOpenSidebar,
  onClear,
  onOpenAnalyze,
  onOpenCompare,
}: {
  business: string | null
  count: number | null
  onOpenSidebar: () => void
  onClear: () => void
  onOpenAnalyze: () => void
  onOpenCompare: () => void
}) {
  return (
    <header className="flex h-[72px] flex-shrink-0 items-center border-b border-white/10 bg-white/5 px-6 backdrop-blur-xl sm:px-8">
      <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="-ml-1 rounded-lg p-2 text-text-2 transition hover:bg-white/10 hover:text-text active:scale-90 lg:hidden"
            aria-label="Open conversation list"
          >
            <svg width="24" height="24" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M2 5h14M2 9h14M2 13h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
          <span className="font-display truncate text-lg font-bold tracking-tight text-text">
            {business ?? 'Select or ingest a business to start chatting'}
          </span>
          {count != null && (
            <span className="mono-label flex-shrink-0 rounded-full bg-brand/15 px-3 py-1 text-[11px] text-brand">
              {count} reviews
            </span>
          )}
        </div>
        <div className="flex flex-shrink-0 gap-2.5">
          <HeaderButton onClick={onClear} disabled={!business} label="Clear" />
          <HeaderButton onClick={onOpenAnalyze} disabled={!business} label="Analyze" />
          <HeaderButton onClick={onOpenCompare} disabled={!business} label="Compare" />
        </div>
      </div>
    </header>
  )
}

function HeaderButton({
  onClick,
  disabled,
  label,
}: {
  onClick: () => void
  disabled: boolean
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="hover-glow rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-text-2 transition hover:border-brand/40 hover:text-brand active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/15 disabled:hover:text-text-2 disabled:active:scale-100"
    >
      {label}
    </button>
  )
}
