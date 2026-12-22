/** One segment per step, filled up to this one. */
export function StepBar({ steps, at }: { steps: string[]; at: number }) {
  return (
    <ol aria-label="Steps" className="flex gap-1">
      {steps.map((title, i) => (
        <li key={title} aria-current={i === at ? 'step' : undefined} className={`h-2 flex-1 rounded-full transition-colors duration-[var(--dur-move)] ${i <= at ? 'bg-accent' : 'bg-foreground/15'}`}>
          <span className="sr-only">{title}{i < at ? ', done' : ''}</span>
        </li>
      ))}
    </ol>
  )
}
