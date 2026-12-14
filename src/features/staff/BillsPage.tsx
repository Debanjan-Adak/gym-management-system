import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { CaretDown, CaretUp, CaretUpDown } from '@phosphor-icons/react'
import {
  createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, RowTag } from '@/components/shared/ListCard'
import { Pagination } from '@/components/shared/Pagination'
import { QueryList } from '@/components/shared/QueryState'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { SearchField } from '@/components/shared/SearchField'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { sendBill } from './bill-share'
import { useAllInvoices, type BillWithLines } from './billing-api'

type Status = 'all' | 'DUE' | 'PAID' | 'VOID'
const STATUS_LABEL: Record<string, string> = { DUE: 'Due', PAID: 'Paid', VOID: 'Void' }
const memberName = (b: BillWithLines) => ((b.billing_snapshot ?? {}) as { member_name?: string | null }).member_name || 'Member'
const memberPhone = (b: BillWithLines) => ((b.billing_snapshot ?? {}) as { member_phone?: string | null }).member_phone ?? ''
const left = (b: BillWithLines) => (b.status === 'DUE' ? Number(b.total) - Number(b.amount_paid) : 0)

const col = createColumnHelper<BillWithLines>()
const head = 'text-xs font-semibold text-muted-foreground'

function SortHead({ label, sorted, onClick, right }: { label: string; sorted: false | 'asc' | 'desc'; onClick: (e: unknown) => void; right?: boolean }) {
  const Icon = sorted === 'asc' ? CaretUp : sorted === 'desc' ? CaretDown : CaretUpDown
  return (
    <button type="button" onClick={onClick} className={`-mx-1 inline-flex items-center gap-1 rounded-md px-1 ${head} hover:text-foreground ${right ? 'flex-row-reverse' : ''}`}>
      {label}
      <Icon size={14} aria-hidden="true" className={sorted ? '' : 'opacity-50'} />
    </button>
  )
}

/** Every bill in one table: search by member, phone or bill number, filter by state, sort, and send a bill to the
 *  member on WhatsApp from its menu. Shared by owner and front desk. */
export default function BillsPage() {
  const base = useLocation().pathname.startsWith('/reception') ? '/reception' : '/owner'
  const navigate = useNavigate()
  const bills = useAllInvoices()
  const [status, setStatus] = useState<Status>('all')
  const [q, setQ] = useState('')
  const [sorting, setSorting] = useState<SortingState>([{ id: 'issued_on', desc: true }])
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 })
  const all = bills.data ?? []
  const data = useMemo(() => (status === 'all' ? all : all.filter((b) => b.status === status)), [all, status])
  const outstanding = all.reduce((s, b) => s + left(b), 0)

  const columns = useMemo(() => [
    col.accessor((b) => memberName(b), {
      id: 'member',
      header: ({ column }) => <SortHead label="Member" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} />,
      cell: ({ row }) => (
        <Link to={`${base}/members/${row.original.member_user_id}`} className="flex min-w-0 items-center gap-3 hover:underline">
          <Avatar name={memberName(row.original)} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{memberName(row.original)}</span>
            <span className="block truncate text-xs text-muted-foreground sm:hidden">{row.original.invoice_number} · {shortDate(row.original.issued_on)}</span>
          </span>
        </Link>
      ),
    }),
    col.accessor('invoice_number', { header: () => <span className={head}>Bill</span>, enableSorting: false, cell: (c) => <span className="font-mono text-xs text-muted-foreground">{c.getValue()}</span> }),
    col.accessor('issued_on', {
      header: ({ column }) => <SortHead label="Date" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} />,
      cell: (c) => <span className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">{shortDate(c.getValue())}</span>,
    }),
    col.accessor('status', {
      header: () => <span className={head}>State</span>, enableSorting: false,
      cell: ({ row }) => {
        const b = row.original
        return <RowTag tone={b.status === 'PAID' ? 'good' : b.status === 'DUE' ? 'warn' : 'neutral'}>{b.status === 'DUE' && Number(b.amount_paid) > 0 ? `${formatINR(left(b))} left` : (STATUS_LABEL[b.status] ?? b.status)}</RowTag>
      },
    }),
    col.accessor((b) => Number(b.total), {
      id: 'total',
      header: ({ column }) => <div className="flex justify-end"><SortHead label="Total" right sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} /></div>,
      cell: (c) => <span className="block whitespace-nowrap text-right text-sm font-semibold tabular-nums">{formatINR(c.getValue())}</span>,
    }),
    col.display({
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => {
        const b = row.original
        return (
          <div className="flex justify-end">
            <RowMenu label={`Actions for bill ${b.invoice_number}`}>
              {(close) => (
                <>
                  <MenuItem onClick={() => { close(); void sendBill(b) }}>Send on WhatsApp</MenuItem>
                  <MenuItem onClick={() => { close(); navigate(`${base}/invoices/${b.id}/print`) }}>Print</MenuItem>
                  <MenuItem onClick={() => { close(); navigate(`${base}/members/${b.member_user_id}`) }}>Open member</MenuItem>
                </>
              )}
            </RowMenu>
          </div>
        )
      },
    }),
  ], [base, navigate])

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: q, pagination },
    onSortingChange: setSorting,
    onGlobalFilterChange: setQ,
    onPaginationChange: setPagination,
    // One box searches the member's name and phone and the bill number.
    globalFilterFn: (row, _id, value: string) =>
      `${memberName(row.original)} ${memberPhone(row.original)} ${row.original.invoice_number}`.toLowerCase().includes(value.trim().toLowerCase()),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: true,
  })
  const shown = table.getFilteredRowModel().rows.length
  // Bill number and date have their own columns from tablet width; on phones they sit under the name.
  const hide = (id: string) => (id === 'invoice_number' || id === 'issued_on' ? 'hidden sm:table-cell' : '')

  return (
    <>
      <div className="mb-4 flex items-end justify-between gap-4">
        <h1 className="text-4xl font-black">Bills</h1>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Left to collect</p>
          <p className="text-lg font-semibold tabular-nums">{formatINR(outstanding)}</p>
        </div>
      </div>
      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs label="Show bills" value={status} onChange={(s) => { setStatus(s); setPagination((p) => ({ ...p, pageIndex: 0 })) }} tabs={[
          { id: 'all', label: 'All', count: all.length },
          { id: 'DUE', label: 'Due', count: all.filter((b) => b.status === 'DUE').length },
          { id: 'PAID', label: 'Paid', count: all.filter((b) => b.status === 'PAID').length },
        ]} />
        <SearchField value={q} onChange={setQ} label="Search bills" placeholder="Member, phone or bill number" className="w-full lg:max-w-xs" />
      </div>
      <QueryList query={bills} emptyTitle="No bills yet">
        {() => (
          <div className="overflow-hidden rounded-[var(--radius-lg)] border bg-card">
            <table className="w-full table-fixed text-left sm:table-auto">
              <thead className="bg-secondary/60">
                {table.getHeaderGroups().map((g) => (
                  <tr key={g.id}>
                    {g.headers.map((h) => (
                      <th key={h.id} className={`h-10 px-3 first:pl-4 last:w-12 last:pr-2 ${h.column.id === 'total' ? 'w-24' : ''} ${h.column.id === 'status' ? 'w-28' : ''} ${hide(h.column.id)}`}>
                        {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((r) => (
                  <tr key={r.id} className="border-t transition-colors hover:bg-foreground/5">
                    {r.getVisibleCells().map((c) => (
                      <td key={c.id} className={`px-3 py-2.5 first:pl-4 last:pr-2 ${hide(c.column.id)}`}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>
                    ))}
                  </tr>
                ))}
                {shown === 0 && (
                  <tr><td colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">{q ? 'No bill matches that search' : 'No bills here'}</td></tr>
                )}
              </tbody>
            </table>
            <div className="flex flex-col items-center gap-2 border-t px-3 py-3 sm:flex-row sm:justify-between">
              <p className="text-sm text-muted-foreground tabular-nums">{shown} {shown === 1 ? 'bill' : 'bills'}</p>
              <Pagination page={pagination.pageIndex} count={table.getPageCount()} onPage={(p) => table.setPageIndex(p)} />
            </div>
          </div>
        )}
      </QueryList>
    </>
  )
}
