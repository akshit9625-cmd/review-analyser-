function confidenceColor(c: number) {
  if (c >= 0.75) return { bar: 'confidence-fill-success', text: 'text-success' }
  if (c >= 0.5) return { bar: 'confidence-fill-warning', text: 'text-warning' }
  return { bar: 'confidence-fill-danger', text: 'text-danger' }
}

export function ConfidenceBar({
  confidence,
  warning,
}: {
  confidence: number
  warning: string | null
}) {
  const pct = Math.round(confidence * 100)
  const color = confidenceColor(confidence)

  return (
    <div className="mt-2">
      <div className="flex items-center gap-3">
        <span className="mono-label text-[11px] text-text-2">Confidence</span>
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-black/30"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Answer confidence"
        >
          <div
            className={`confidence-fill h-full rounded-full transition-[width] duration-500 ${color.bar}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className={`font-mono min-w-10 text-right text-sm font-bold ${color.text}`}>{pct}%</span>
      </div>
      {warning && (
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-warning/25 bg-warning/15 px-3 py-1.5 text-xs font-semibold text-warning">
          ⚠ {warning}
        </div>
      )}
    </div>
  )
}
