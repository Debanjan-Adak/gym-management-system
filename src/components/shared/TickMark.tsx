/** A tick that draws itself. Size it with a size-* class. */
export function TickMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path pathLength={1} className="tick-draw" d="M5 15l6 6L23 8" />
    </svg>
  )
}
