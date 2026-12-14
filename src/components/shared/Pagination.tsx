import { CaretDown, CaretLeft, CaretRight } from '@phosphor-icons/react'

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

const SIZES = [10, 25, 50]

/** The OpenDesigner pagination part (src/styles/odl.css): "Showing 11–20 of 84", rows per page, and
 *  Previous · 1 2 3 · Next. Narrow containers swap the page list for "Page 2 of 9". Pages count from 0. */
export function Pagination({ page, count, total, pageSize, onPage, onPageSize }: {
  page: number; count: number; total: number; pageSize: number; onPage: (p: number) => void; onPageSize?: (n: number) => void
}) {
  if (total === 0) return null
  const first = page * pageSize + 1
  const last = Math.min(total, first + pageSize - 1)
  return (
    <nav className="odl-pagination" aria-label="Pagination">
      <div className="odl-bar">
        <div className="odl-info">
          <p className="odl-count" aria-live="polite">Showing <b>{first.toLocaleString('en-IN')}–{last.toLocaleString('en-IN')}</b> of <b>{total.toLocaleString('en-IN')}</b></p>
          {onPageSize && (
            <label className="odl-rows">Rows per page
              <span className="odl-select">
                <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
                  {SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <CaretDown aria-hidden="true" />
              </span>
            </label>
          )}
        </div>
        {count > 1 && (
          <div className="odl-pager">
            <button type="button" className="odl-step" aria-label="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)}>
              <CaretLeft aria-hidden="true" /><span>Previous</span>
            </button>
            <ol>
              {pages(page, count).map((p, i) =>
                p === 'gap' ? (
                  <li key={`gap-${i}`} className="odl-gap" aria-hidden="true">…</li>
                ) : (
                  <li key={p}>
                    <button type="button" className="odl-page" aria-label={p === count - 1 ? `Page ${p + 1}, last page` : `Page ${p + 1}`}
                      aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)}>{p + 1}</button>
                  </li>
                ),
              )}
            </ol>
            <p className="odl-of">Page {page + 1} <span>of {count}</span></p>
            <button type="button" className="odl-step" aria-label="Next page" disabled={page >= count - 1} onClick={() => onPage(page + 1)}>
              <span>Next</span><CaretRight aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </nav>
  )
}
