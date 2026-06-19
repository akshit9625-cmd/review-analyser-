export function TypingDots() {
  return (
    <div className="flex gap-1.5 px-0.5 py-2" role="status" aria-label="Generating answer">
      <span className="h-2 w-2 animate-bounce rounded-full bg-text-3 [animation-delay:-0.3s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-text-3 [animation-delay:-0.15s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-text-3" />
    </div>
  )
}
