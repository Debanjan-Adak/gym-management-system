import { CsvButton } from '@/components/shared/ListToolbar'
import type { ReactNode } from 'react'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { downloadCsv } from '@/lib/csv'
import { btn } from '@/components/shared/styles'

export type Column<T> = { key: string; label: string; csv: (r: T) => string | number | null | undefined; show?: (r: T) => ReactNode; num?: boolean }


/** Kept for callers: the shared CSV button, hidden when there is nothing to download. */
export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return disabled ? null : <CsvButton onClick={onClick} />
}

/** A plain scrolling table with an Export CSV button. The CSV has exactly the columns shown. */
export function ReportTable<T>({ title, columns, rows, filename, empty = 'Nothing in this range', limit }: {
  title?: string; columns: Column<T>[]; rows: T[]; filename: string; empty?: string; limit?: number
}) {
  // A fixed "top N" keeps its slice; a full report is split into pages (the CSV still has every row).
  const paged = usePaged(rows)
  const shown = limit ? rows.slice(0, limit) : paged.rows
  return (
    <div className="rounded-[var(--radius-lg)] border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {title && <h2 className="text-lg font-extrabold leading-none">{title}</h2>}
        <div className="ml-auto">
          <ExportButton disabled={rows.length === 0} onClick={() => downloadCsv(filename, [columns.map((c) => c.label), ...rows.map((r) => columns.map((c) => c.csv(r)))])} />
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          <ul className="divide-y divide-dashed divide-border lg:hidden">
            {shown.map((r, i) => (
              <li key={i} className="py-3">
                <p className="min-w-0 break-words font-semibold">{columns[0].show ? columns[0].show(r) : (columns[0].csv(r) ?? '')}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                  {columns.slice(1).map((c) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{c.label}</dt>
                      <dd className={`break-words text-sm ${c.num ? 'tabular-nums' : ''}`}>{c.show ? c.show(r) : (c.csv(r) ?? '–')}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col" className={`py-2 pr-4 font-medium last:pr-0 ${c.num ? 'text-right' : ''}`}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i} className="border-t border-dashed border-border">
                  {columns.map((c) => (
                    <td key={c.key} className={`py-2 pr-4 align-top last:pr-0 ${c.num ? 'text-right tabular-nums' : ''}`}>{c.show ? c.show(r) : (c.csv(r) ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {!limit && <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />}
          {limit && rows.length > limit && <p className="mt-2 text-xs text-[var(--text-faint)]">Showing {limit} of {rows.length}. The CSV has all of them.</p>}
        </>
      )}
    </div>
  )
}

/** Loading / error wrapper for a report section. */
export function Loading({ q, children }: { q: { isPending: boolean; isError: boolean; refetch: () => unknown }; children: () => ReactNode }) {
  if (q.isPending) return <div aria-busy="true" aria-label="Loading" className="skeleton h-40 rounded-[var(--radius-lg)]" />
  if (q.isError) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
        <p className="font-semibold">Couldn't load this</p>
        <button onClick={() => q.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
      </div>
    )
  }
  return <>{children()}</>
}
