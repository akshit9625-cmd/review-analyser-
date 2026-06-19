export function Avatar({ kind, thinking }: { kind: 'bot' | 'user'; thinking?: boolean }) {
  if (kind === 'bot') {
    return (
      <div
        className={
          'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-brand/30 bg-brand/15 text-brand transition-shadow ' +
          (thinking ? 'animate-thinking' : '')
        }
        aria-hidden="true"
      >
        <svg width="19" height="19" viewBox="0 0 16 16" fill="none">
          <path
            d="M8 1l1.4 4.6L14 7l-4.6 1.4L8 13l-1.4-4.6L2 7l4.6-1.4L8 1z"
            fill="currentColor"
          />
        </svg>
      </div>
    )
  }
  return (
    <div
      className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-secondary/30 bg-secondary/15 text-sm font-bold text-secondary"
      aria-hidden="true"
    >
      Y
    </div>
  )
}
