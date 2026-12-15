import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { CaretDown, CaretUp, CaretUpDown, Gear } from '@phosphor-icons/react'
import {
  createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, Avatar, RowTag, rowActionBtn } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { Pagination } from '@/components/shared/Pagination'
import { QueryList } from '@/components/shared/QueryState'
import { SearchBar, SearchField } from '@/components/shared/SearchField'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { sendBill } from './bill-share'
import { BillPreview } from './BillPreview'
import { useAllInvoices, type BillWithLines } from './billing-api'
import { BillForm, type BillMode } from './InvoicesPanel'
import { NewBillFlow } from './NewBillFlow'
import { classLabel, useMemberDirectory, type DirectoryRow } from './members-api'

type Status = 'all' | 'DUE' | 'PAID' | 'VOID'
const STATUS_LABEL: Record<string, string> = { DUE: 'Due', PAID: 'Paid', VOID: 'Void' }
const snap = (b: BillWithLines) => (b.billing_snapshot ?? {}) as { member_name?: string | null; member_phone?: string | null }
const left = (b: BillWithLines) => (b.status === 'DUE' ? Number(b.total) - Number(b.amount_paid) : 0)

/** A bill with its member's details, so one search box can match anything about either. */
type Row = BillWithLines & { name: string; email: string; phone: string; plan: string; planEnd: string; planState: string }

/** Every way a date might be typed: 7 Dec, 07 Dec 2026, Dec, 2026-12-07. */
const dateWords = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
  return `${iso.slice(0, 10)} ${f({ day: 'numeric', month: 'short' })} ${f({ day: '2-digit', month: 'short', year: 'numeric' })} ${f({ month: 'long', year: 'numeric' })}`
}

const col = createColumnHelper<Row>()
const head = 'text-sm font-bold text-foreground'

function SortHead({ label, sorted, onClick, right }: { label: string; sorted: false | 'asc' | 'desc'; onClick: (e: unknown) => void; right?: boolean }) {
  const Icon = sorted === 'asc' ? CaretUp : sorted === 'desc' ? CaretDown : CaretUpDown
  return (
    <button type="button" onClick={onClick} className={`-mx-1 inline-flex items-center gap-1 rounded-md px-1 ${head} hover:text-muted-foreground ${right ? 'flex-row-reverse' : ''}`}>
      {label}
      <Icon size={14} aria-hidden="true" className={sorted ? '' : 'opacity-50'} />
    </button>
  )
}

/** One bill opened: the bill as it was sent, and what can be done with it. Owner only: edit, void, reopen. */
function BillDetail({ b, owner, base, onClose }: { b: Row; owner: boolean; base: string; onClose: () => void }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<BillMode | null>(null)
  const unpaid = Number(b.amount_paid) === 0
  const btn = `${rowActionBtn} !h-11`
  return (
    <OpensHere>
      <aside aria-label={`Bill ${b.invoice_number}`} className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate font-bold">{b.invoice_number}</p>
          <button type="button" onClick={onClose} className="shrink-0 text-sm font-medium underline-offset-4 hover:underline">Close</button>
        </div>
        <BillPreview bill={b} />
        <div className="flex flex-wrap gap-2">
          {b.status === 'DUE' && <button type="button" className={btn} onClick={() => setMode('pay')}>Record payment</button>}
          <button type="button" className={btn} onClick={() => void sendBill(b)}>Send</button>
          <button type="button" className={btn} onClick={() => navigate(`${base}/invoices/${b.id}/print`)}>Print</button>
          {owner && b.status === 'DUE' && <button type="button" className={btn} onClick={() => setMode('edit')}>Edit</button>}
          {owner && b.status === 'DUE' && unpaid && <button type="button" className={`${btn} !text-[var(--danger)]`} onClick={() => setMode('void')}>Void</button>}
          {owner && b.status === 'VOID' && <button type="button" className={btn} onClick={() => setMode('reopen')}>Reopen</button>}
          <Link to={`${base}/members/${b.member_user_id}`} className={btn}>Open member</Link>
        </div>
        {b.status === 'VOID' && b.void_reason && <p className="text-sm text-muted-foreground">Voided: {b.void_reason}</p>}
        {mode && <BillForm key={`${b.status}-${b.amount_paid}-${mode}`} bill={b} mode={mode} onClose={() => setMode(null)} />}
      </aside>
    </OpensHere>
  )
}

/** Every bill in one table, with one search box for anything about the bill or its member. Making a bill and opening one
 *  both happen on this page. Shared by owner and front desk. */
export default function BillsPage() {
  const base = useLocation().pathname.startsWith('/reception') ? '/reception' : '/owner'
  const owner = base === '/owner'
  const bills = useAllInvoices()
  const directory = useMemberDirectory()
  const [params, setParams] = useSearchParams()
  const creating = params.get('new') === '1'
  const openId = params.get('bill')
  const [status, setStatus] = useState<Status>('all')
  const [q, setQ] = useState('')
  const [sorting, setSorting] = useState<SortingState>([{ id: 'issued_on', desc: true }])
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 })

  const setView = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) { if (v === null) p.delete(k); else p.set(k, v) }
    setParams(p, { replace: true })
  }

  const rows: Row[] = useMemo(() => {
    const people = new Map<string, DirectoryRow>((directory.data ?? []).map((m) => [m.user_id, m]))
    return (bills.data ?? []).map((b) => {
      const m = people.get(b.member_user_id)
      return {
        ...b,
        name: m?.full_name || snap(b).member_name || 'Member',
        email: m?.email ?? '',
        phone: m?.phone || snap(b).member_phone || '',
        plan: m?.sub_plan ?? '',
        planEnd: m?.sub_end ?? '',
        planState: m ? classLabel(m) : '',
      }
    })
  }, [bills.data, directory.data])

  const all = rows
  const data = useMemo(() => (status === 'all' ? all : all.filter((b) => b.status === status)), [all, status])
  const outstanding = all.reduce((s, b) => s + left(b), 0)
  const open = openId ? all.find((b) => b.id === openId) ?? null : null

  const columns = useMemo(() => [
    col.accessor('name', {
      header: ({ column }) => <SortHead label="Member" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} />,
      cell: ({ row }) => (
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={row.original.name} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{row.original.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{row.original.email || row.original.phone}</span>
          </span>
        </span>
      ),
    }),
    col.accessor('phone', { header: () => <span className={head}>Phone</span>, enableSorting: false, cell: (c) => <span className="text-sm tabular-nums">{c.getValue() || '–'}</span> }),
    col.accessor('planEnd', {
      id: 'planEnd',
      header: ({ column }) => <SortHead label="Plan ends" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} />,
      cell: ({ row }) => (
        <span className="block text-sm">
          {row.original.planEnd ? <span className="tabular-nums">{shortDate(row.original.planEnd)}</span> : <span className="text-muted-foreground">No plan</span>}
          {row.original.plan && <span className="block truncate text-xs text-muted-foreground">{row.original.plan}</span>}
        </span>
      ),
    }),
    col.accessor('issued_on', {
      header: ({ column }) => <SortHead label="Bill" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} />,
      cell: ({ row }) => (
        <span className="block text-sm">
          <span className="whitespace-nowrap font-mono text-xs">{row.original.invoice_number}</span>
          <span className="block text-xs text-muted-foreground tabular-nums">{shortDate(row.original.issued_on)}</span>
        </span>
      ),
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
      cell: (c) => <span className="block text-right"><Amount value={formatINR(c.getValue())} /></span>,
    }),
  ], [])

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: q, pagination },
    onSortingChange: setSorting,
    onGlobalFilterChange: setQ,
    onPaginationChange: setPagination,
    // One box searches everything about the bill and its member: name, email, phone, plan, plan end date (any way it is
    // written), bill number, date, state, amount and note. Every word typed must match somewhere.
    globalFilterFn: (row, _id, value: string) => {
      const b = row.original
      const hay = [
        b.name, b.email, b.phone, b.plan, b.planState, b.invoice_number, STATUS_LABEL[b.status], b.notes, b.void_reason,
        dateWords(b.planEnd), dateWords(b.issued_on), dateWords(b.due_on), String(Number(b.total)), formatINR(Number(b.total)),
      ].join(' ').toLowerCase()
      return value.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: true,
  })
  const shown = table.getFilteredRowModel().rows.length
  // Phone and plan columns come in from tablet and desktop width; on phones the name carries the email.
  const hide = (id: string) => (id === 'phone' ? 'hidden lg:table-cell' : id === 'planEnd' ? 'hidden sm:table-cell' : '')

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl font-black">Bills</h1>
        <div className="flex items-end gap-4">
          <div className="text-right">
            <p className="whitespace-nowrap text-xs text-muted-foreground">Left to collect</p>
            <p className="text-lg font-semibold tabular-nums">{formatINR(outstanding)}</p>
          </div>
          {owner && (
            <Link to="/owner/billing" aria-label="Bill settings" title="What prints on bills" className="grid size-11 place-items-center rounded-full border hover:bg-foreground/10">
              <Gear size={20} aria-hidden="true" />
            </Link>
          )}
          <AddAction label="New bill" text="New bill" onClick={() => setView({ new: '1', bill: null })} />
        </div>
      </div>

      {creating && <OpensHere><NewBillFlow owner={owner} onClose={() => setView({ new: null })} /></OpensHere>}

      <SearchBar count={shown} noun={['bill', 'bills']} filters={
        <FilterTabs label="Show bills" value={status} onChange={(s) => { setStatus(s); setPagination((p) => ({ ...p, pageIndex: 0 })) }} tabs={[
          { id: 'all', label: 'All', count: all.length },
          { id: 'DUE', label: 'Due', count: all.filter((b) => b.status === 'DUE').length },
          { id: 'PAID', label: 'Paid', count: all.filter((b) => b.status === 'PAID').length },
          { id: 'VOID', label: 'Void', count: all.filter((b) => b.status === 'VOID').length },
        ]} />
      }>
        <SearchField value={q} onChange={setQ} label="Search bills" placeholder="Name, email, plan end…" />
      </SearchBar>

      <QueryList query={bills} emptyTitle="No bills yet">
        {() => (
          <div className={open ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]' : ''}>
            <div className="min-w-0 overflow-hidden rounded-[var(--radius-lg)] border bg-card">
              <table className="w-full text-left">
                <thead className="border-b bg-secondary/60">
                  {table.getHeaderGroups().map((g) => (
                    <tr key={g.id}>
                      {g.headers.map((h) => (
                        <th key={h.id} className={`h-11 whitespace-nowrap px-3 first:pl-4 last:pr-4 ${h.column.id === 'total' ? 'w-28' : ''} ${h.column.id === 'status' ? 'w-32' : ''} ${hide(h.column.id)}`}>
                          {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((r) => {
                    const on = r.original.id === openId
                    return (
                      <tr
                        key={r.id}
                        onClick={() => setView({ bill: on ? null : r.original.id, new: null })}
                        className={`cursor-pointer border-t transition-colors ${on ? 'bg-secondary' : 'hover:bg-foreground/5'}`}
                      >
                        {r.getVisibleCells().map((c, i) => (
                          <td key={c.id} className={`px-3 py-3 first:pl-4 last:pr-4 ${hide(c.column.id)}`}>
                            {i === 0 ? (
                              <button type="button" aria-expanded={on} aria-label={`Open bill ${r.original.invoice_number} for ${r.original.name}`} className="block w-full min-w-0 text-left">
                                {flexRender(c.column.columnDef.cell, c.getContext())}
                              </button>
                            ) : flexRender(c.column.columnDef.cell, c.getContext())}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                  {shown === 0 && (
                    <tr><td colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">{q ? 'No bill matches that search' : 'No bills here'}</td></tr>
                  )}
                </tbody>
              </table>
              <Pagination
                page={pagination.pageIndex}
                count={table.getPageCount()}
                total={table.getFilteredRowModel().rows.length}
                pageSize={pagination.pageSize}
                onPage={(p) => table.setPageIndex(p)}
                onPageSize={(n) => table.setPagination({ pageIndex: 0, pageSize: n })}
              />
            </div>
            {open && <BillDetail key={open.id} b={open} owner={owner} base={base} onClose={() => setView({ bill: null })} />}
          </div>
        )}
      </QueryList>
    </>
  )
}
