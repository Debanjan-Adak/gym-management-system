import { NoValue } from '@/components/shared/NoValue'
import { CsvButton } from '@/components/shared/ListToolbar'
import { useState, type ReactNode } from 'react'
import { CaretRight } from '@phosphor-icons/react'
import { Sheet } from '@/components/shared/Sheet'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { downloadCsv } from '@/lib/csv'
import { btn } from '@/components/shared/styles'
import { isMoney } from '@/lib/format'

export type Column<T> = { key: string; label: string; csv: (r: T) => string | number | null | undefined; show?: (r: T) => ReactNode; num?: boolean
  /** On a phone's one-line row: `line` goes under the name, `end` is the figure on the right. Without any, the second column is the line and the last number the figure. */
  brief?: 'line' | 'end'
  /** Money owed or paid out: danger text. Any other rupee figure is green, unless it is below zero. */
  owed?: boolean
  /** Only in the opened row and the CSV, on every screen. */
  detail?: boolean }


/** Kept for callers: the shared CSV button, hidden when there is nothing to download. */
export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return disabled ? null : <CsvButton onClick={onClick} />
}

/** A list with an Export CSV button. A phone shows one short line a row (name, one fact, one figure); tapping it opens every
 *  column. A PC shows the table. The CSV has every column. */
export function ReportTable<T>({ title, columns, rows, filename, empty = 'Nothing in this range', rowEnd, actions }: {
  title?: string; columns: Column<T>[]; rows: T[]; filename: string; empty?: string
  /** One thing to do with a row, beside it (WhatsApp). */
  rowEnd?: (r: T) => ReactNode
  /** Buttons under the opened row. Given, a PC row opens too. */
  actions?: (r: T) => ReactNode
}) {
  // Split into pages; the CSV still has every row.
  const paged = usePaged(rows)
  const shown = paged.rows
  const [open, setOpen] = useState<T | null>(null)
  const cell = (c: Column<T>, r: T) => {
    const v = (c.show ? c.show(r) : c.csv(r)) ?? ''
    return typeof v === 'string' && isMoney(v) ? <span className={c.owed || v.startsWith('-') ? 'text-destructive' : 'money'}>{v}</span> : v
  }
  const rest = columns.slice(1)
  const picked = rest.some((c) => c.brief)
  const end = picked ? rest.find((c) => c.brief === 'end') : [...rest].reverse().find((c) => c.num)
  const line = picked ? rest.filter((c) => c.brief === 'line') : rest.filter((c) => c !== end).slice(0, 1)
  const table = columns.filter((c) => !c.detail)
  return (
    <div className="kit-tone-ink kit-card min-w-0 rounded-[var(--radius-lg)] p-4">
      <div className="mb-2 flex min-h-12 flex-wrap items-center justify-between gap-2">
        {title && <h2 className="min-w-0 text-lg font-extrabold leading-6">{title}<span className="kit-note ml-2 tabular-nums">{rows.length}</span></h2>}
        <div className="ml-auto">
          <ExportButton disabled={rows.length === 0} onClick={() => downloadCsv(filename, [columns.map((c) => c.label), ...rows.map((r) => columns.map((c) => c.csv(r)))])} />
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-base text-muted-foreground">{empty}</p>
      ) : (
        <>
          <ul className="divide-y divide-[var(--border-strong)] lg:hidden">
            {shown.map((r, i) => (
              <li key={i} className="flex items-center gap-2">
                <button type="button" onClick={() => setOpen(r)} aria-haspopup="dialog" className="kit-row flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold leading-6">{cell(columns[0], r) || 'Not set'}</span>
                    {line.length > 0 && <span className="kit-note block truncate text-base leading-6">{line.map((c, n) => <span key={c.key}>{n > 0 && ', '}{cell(c, r)}</span>)}</span>}
                  </span>
                  {end && <span className="shrink-0 text-base font-extrabold tabular-nums">{cell(end, r)}</span>}
                  {!rowEnd && <CaretRight size={16} weight="bold" className="kit-note shrink-0" aria-hidden="true" />}
                </button>
                {rowEnd?.(r)}
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {table.map((c) => <TableHead key={c.key} scope="col" className={c.num ? 'text-right' : ''}>{c.label}</TableHead>)}
                  {rowEnd && <TableHead className="w-14"><span className="sr-only">WhatsApp</span></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((r, i) => (
                  <TableRow key={i}>
                    {table.map((c, n) => (
                      <TableCell key={c.key} className={c.num ? 'text-right' : ''}>
                        {actions && n === 0
                          ? <button type="button" onClick={() => setOpen(r)} aria-haspopup="dialog" className="inline-flex min-h-11 items-center font-bold hover:underline">{cell(c, r)}</button>
                          : cell(c, r)}
                      </TableCell>
                    ))}
                    {rowEnd && <TableCell>{rowEnd(r)}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </>
      )}
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? String(columns[0].csv(open) ?? '') : ''} footer={open && actions ? actions(open) : undefined}>
        {open && (
          <dl className="flex flex-col divide-y divide-[var(--border-strong)] text-base">
            {rest.map((c) => (
              <div key={c.key} className="flex min-h-12 items-center justify-between gap-4 py-2">
                <dt className="shrink-0 text-muted-foreground">{c.label}</dt>
                <dd className={`min-w-0 text-right font-bold [overflow-wrap:anywhere] ${c.num ? 'tabular-nums' : ''}`}>{cell(c, open) || <NoValue />}</dd>
              </div>
            ))}
          </dl>
        )}
      </Sheet>
    </div>
  )
}

/** Loading / error wrapper for a report section. */
export function Loading({ q, children }: { q: { isPending: boolean; isLoadingError: boolean; refetch: () => unknown }; children: () => ReactNode }) {
  if (q.isPending) return <div aria-busy="true" aria-label="Loading" className="skeleton h-40 rounded-[var(--radius-lg)]" />
  if (q.isLoadingError) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
        <p className="font-semibold">Couldn’t load this</p>
        <button onClick={() => q.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
      </div>
    )
  }
  return <>{children()}</>
}
