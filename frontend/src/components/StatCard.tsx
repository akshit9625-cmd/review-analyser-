export function StatCard({ value, label, color }: { value: number; label: string; color?: string }) {
  return (
    <div className="glass flex-1 min-w-[100px] rounded-lg px-4 py-3.5">
      <div className={`font-display text-2xl font-bold tracking-tight ${color ?? 'text-text'}`}>{value}</div>
      <div className="mono-label mt-1 text-[10.5px] text-text-2">{label}</div>
    </div>
  )
}
