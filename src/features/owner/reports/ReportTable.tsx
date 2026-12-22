import { NoValue } from '@/components/shared/NoValue'
import { CsvButton } from '@/components/shared/ListToolbar'
import type { ReactNode } from 'react'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { downloadCsv } from '@/lib/csv'
import { btn } from '@/components/shared/styles'

export type Column<T> = { key: string; label: string; csv: (r: T) => string | number | null | undefined; show?: (r: T) => ReactNode; num?: boolean }


/** Kept for callers: the shared CSV button, hidden when there is nothing to download. */
export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return disabled ? null : <CsvButton onClick={onClick} />
}

/** A plain scrolling table with an Export CSV button. The CSV has exactly the columns shown. */
export function ReportTable<T>({ title, columns, rows, filename, empty = 'Nothing in this range' }: {
  title?: string; columns: Column<T>[]; rows: T[]; filename: string; empty?: string
}) {
  // Split into pages; the CSV still has every row.
  const paged = usePaged(rows)
  const shown = paged.rows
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
          <ul className="flex flex-col gap-2 lg:hidden">
            {shown.map((r, i) => (
              <li key={i} className="rounded-[var(--radius-md)] bg-foreground/[0.06] p-4">
                <p className="min-w-0 break-words font-semibold">{columns[0].show ? columns[0].show(r) : (columns[0].csv(r) ?? '')}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                  {columns.slice(1).map((c) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-base text-muted-foreground">{c.label}</dt>
                      <dd className={`break-words text-base font-bold ${c.num ? 'tabular-nums' : ''}`}>{c.show ? c.show(r) : (c.csv(r) ?? <NoValue />)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {columns.map((c) => <TableHead key={c.key} scope="col" className={c.num ? 'text-right' : ''}>{c.label}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((r, i) => (
                  <TableRow key={i}>
                    {columns.map((c) => <TableCell key={c.key} className={c.num ? 'text-right' : ''}>{c.show ? c.show(r) : (c.csv(r) ?? '')}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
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
        <p className="font-semibold">Couldn’t load this</p>
        <button onClick={() => q.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
      </div>
    )
  }
  return <>{children()}</>
}
