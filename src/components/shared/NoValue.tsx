/** A missing value: three solid round dots, sized by the text around them. */
export function NoValue({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.2em] align-middle ${className}`}>
      {[0, 1, 2].map((i) => <span key={i} aria-hidden="true" className="size-[0.28em] min-h-1 min-w-1 rounded-full bg-current" />)}
      <span className="sr-only">None</span>
    </span>
  )
}
