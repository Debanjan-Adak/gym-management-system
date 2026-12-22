/** The markr. Intelligence mark: a spark and its small twin, made of round dots, the app's own dot language. `thinking` sends a pulse outwards
 *  from the middle while an answer is on its way. */
const DOTS: [number, number, number][] = [
  [10, 14, 3.4], [10, 8.4, 2.1], [10, 19.6, 2.1], [4.4, 14, 2.1], [15.6, 14, 2.1],
  [10, 4.4, 1.2], [19.6, 14, 1.2], [19, 5, 2.4],
]
export function MarkrMark({ size = 24, thinking = false, className = '' }: { size?: number; thinking?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={`shrink-0 ${className}`}>
      {DOTS.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} className={thinking ? 'markr-dot' : ''} style={thinking ? { animationDelay: `${i === 0 ? 0 : i < 5 ? 150 : 300}ms` } : undefined} />)}
    </svg>
  )
}
