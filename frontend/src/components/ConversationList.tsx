import { useAppState } from '../hooks/useAppState'

export function ConversationList({ onSelect }: { onSelect: (name: string) => void }) {
  const { state, refreshBusinesses, selectBusiness } = useAppState()

  if (state.businessesStatus === 'loading' || state.businessesStatus === 'idle') {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading conversations">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-white/5" />
        ))}
      </div>
    )
  }

  if (state.businessesStatus === 'error') {
    return (
      <div className="rounded-md border border-danger/30 bg-danger/15 p-3 text-xs text-danger">
        <p className="mb-2">{state.businessesError ?? 'Failed to load businesses.'}</p>
        <button
          type="button"
          onClick={() => refreshBusinesses()}
          className="rounded-md border border-danger/40 px-2.5 py-1 font-semibold hover:bg-danger/10"
        >
          Retry
        </button>
      </div>
    )
  }

  if (!state.businesses.length) {
    return (
      <p className="px-1 text-xs text-text-3">
        Nothing ingested yet — click &ldquo;New business&rdquo; above.
      </p>
    )
  }

  // Plain list of buttons rather than role="listbox"/"option": that ARIA
  // pattern implies arrow-key navigation between options, which isn't
  // implemented here. Claiming the role without the behavior would mislead
  // screen reader users more than it'd help them — Tab + Enter works fine.
  return (
    <ul className="flex flex-col gap-1" aria-label="Conversations">
      {state.businesses.map((b) => {
        const active = b.name === state.currentBusiness
        return (
          <li key={b.name}>
            <button
              type="button"
              aria-current={active ? 'true' : undefined}
              onClick={() => {
                selectBusiness(b.name)
                onSelect(b.name)
              }}
              className={
                'relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-lg border px-3.5 py-3.5 text-left transition active:scale-[.98] ' +
                (active
                  ? 'border-brand-strong/30 bg-gradient-to-r from-brand-strong/25 to-transparent'
                  : 'border-transparent hover:translate-x-0.5 hover:bg-white/5')
              }
            >
              <span
                aria-hidden="true"
                className={
                  'absolute left-0 top-2.5 bottom-2.5 w-1 rounded-full bg-brand-strong transition-transform duration-200 ' +
                  (active ? 'scale-y-100 glow-brand' : 'scale-y-0')
                }
              />
              <span className={'truncate text-sm ' + (active ? 'font-semibold text-brand' : 'text-text')}>
                {b.name}
              </span>
              <span
                className={
                  'mono-label flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] ' +
                  (active ? 'bg-brand-strong/20 text-brand' : 'bg-surface-3 text-text-2')
                }
              >
                {b.count}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
