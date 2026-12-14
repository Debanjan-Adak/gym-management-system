import { CaretLeft, CaretRight } from '@phosphor-icons/react'

/** Page numbers around the current one: all when there are few, else first, last and two each side, with gaps. */
function pages(current: number, count: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i)
  const keep = new Set([0, count - 1, current - 1, current, current + 1].filter((p) => p >= 0 && p < count))
  const out: (number | 'gap')[] = []
  let last = -1
  for (const p of [...keep].sort((a, b) => a - b)) {
    if (p - last > 1) out.push('gap')
    out.push(p)
    last = p
  }
  return out
}

const step = 'inline-flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-foreground/10 disabled:pointer-events-none disabled:opacity-40'

/** "‹ Previous 1 2 3 4 Next ›": the current page is a filled square. Pages count from 0. On phones only the numbers
 *  near the current page fit, so Previous and Next drop their words. */
export function Pagination({ page, count, onPage }: { page: number; count: number; onPage: (p: number) => void }) {
  if (count <= 1) return null
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-1">
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)} className={step} aria-label="Previous page">
        <CaretLeft size={16} weight="bold" aria-hidden="true" /><span className="max-sm:sr-only">Previous</span>
      </button>
      {pages(page, count).map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-muted-foreground">…</span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onPage(p)}
            aria-current={p === page ? 'page' : undefined}
            className={`inline-flex size-11 items-center justify-center rounded-xl text-sm font-semibold tabular-nums transition-colors ${p === page ? 'bg-foreground text-background' : 'hover:bg-foreground/10'}`}
          >
            {p + 1}
          </button>
        ),
      )}
      <button type="button" disabled={page >= count - 1} onClick={() => onPage(page + 1)} className={step} aria-label="Next page">
        <span className="max-sm:sr-only">Next</span><CaretRight size={16} weight="bold" aria-hidden="true" />
      </button>
    </nav>
  )
}
