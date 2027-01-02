import { percents, piePaths } from '@/components/kit/geometry'
import { formatINR } from '@/lib/format'
import type { Slice } from './expense-slices'

// The kit's PieSplit stops at three shares and cannot be tapped, so this is its sibling: five and the rest, each a button.
// Neighbouring fills checked for colour blindness; the names and figures carry identity without colour.
const FILL = ['var(--ref-orange)', 'var(--ref-blue)', 'var(--ref-brown)', 'var(--ref-yellow)', 'var(--ref-lilac)', 'var(--status-neutral)']

export function ExpensePie({ slices, picked, onPick }: { slices: Slice[]; picked: string | null; onPick: (label: string | null) => void }) {
  const values = slices.map((s) => s.value)
  const share = percents(values)
  const toggle = (label: string) => onPick(picked === label ? null : label)
  const dim = (label: string) => (picked && picked !== label ? 'opacity-40' : '')
  return (
    <section aria-label="Spending by type" className="kit-tone-ink kit-card @container grid min-w-0 content-center rounded-[var(--radius-lg)] p-4">
      <div className="flex flex-col items-center gap-4 @md:flex-row">
      <svg viewBox="0 0 100 100" aria-hidden="true" className="size-40 shrink-0">
        {piePaths(values).map((d, i) => (
          <path key={slices[i].label} d={d} fill={FILL[i]} stroke="var(--tile-ink)" strokeWidth={1.5} onClick={() => toggle(slices[i].label)} className={`cursor-pointer ${dim(slices[i].label)}`} />
        ))}
      </svg>
      <ul className="w-full min-w-0 @md:flex-1">
        {slices.map((s, i) => (
          <li key={s.label}>
            <button type="button" aria-pressed={picked === s.label} onClick={() => toggle(s.label)}
              className={`kit-press flex min-h-11 w-full items-center gap-2 rounded-[var(--radius-md)] px-2 text-left text-base aria-pressed:bg-foreground/10 ${dim(s.label)}`}>
              <span aria-hidden="true" className="size-4 shrink-0 rounded-full" style={{ background: FILL[i] }} />
              <span className="min-w-0 flex-1 break-words">{s.label}</span>
              <span className="font-bold tabular-nums text-destructive">{formatINR(s.value)}</span>
              <span className="w-12 text-right tabular-nums">{share[i]}%</span>
            </button>
          </li>
        ))}
      </ul>
      </div>
    </section>
  )
}
