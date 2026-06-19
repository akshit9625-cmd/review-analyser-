import type { Themes } from '../types/api'

export function ThemeChips({ themes }: { themes: Themes }) {
  const entries = Object.entries(themes)
  if (!entries.length) {
    return <p className="mt-2.5 text-xs text-text-2">Not enough data for theme clustering.</p>
  }

  return (
    <div className="mt-3 flex flex-wrap gap-3">
      {entries.map(([key, keywords], i) => (
        <div key={key} className="glass min-w-[150px] flex-1 rounded-lg p-3.5">
          <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-brand">
            Theme {i + 1}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {keywords.map((kw) => (
              <span
                key={kw}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-text"
              >
                {kw}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
