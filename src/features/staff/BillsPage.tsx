import { useMemo, useState, type ReactNode } from 'react'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { ArrowCounterClockwise, CaretDown, CaretUp, CaretUpDown, CurrencyInr, DownloadSimple, PaperPlaneTilt, PencilSimple, Printer, Prohibit, WhatsappLogo } from '@phosphor-icons/react'
import {
  createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { Amount, Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { DataPagination, DataToolbar } from '@/components/shared/DataTable'
import { BillStateTag, TABLE_FRAME } from '@/components/shared/StatusTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AddAction } from '@/components/shared/ListToolbar'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { formatINR } from '@/lib/format'
import { normalizeIndianPhone } from '@/lib/contact'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { downloadBill, sendBill, shareBill } from './bill-share'
import { BillPreview } from './BillPreview'
import { useAllInvoices, type BillWithLines } from './billing-api'
import { BillForm, type BillMode } from './InvoicesPanel'
import { newBillPath } from './NewBillFlow'
import { classLabel, useMemberDirectory, type DirectoryRow } from './members-api'

type Status = 'all' | 'DUE' | 'PAID' | 'VOID'
const STATUS_LABEL: Record<string, string> = { DUE: 'Due', PAID: 'Paid', VOID: 'Void' }
const snap = (b: BillWithLines) => (b.billing_snapshot ?? {}) as { member_name?: string | null; member_phone?: string | null }
const left = (b: BillWithLines) => (b.status === 'DUE' ? Number(b.total) - Number(b.amount_paid) : 0)

/** A bill with its member's details, so one search box can match anything about either. */
type Row = BillWithLines & { name: string; email: string; phone: string; plan: string; planEnd: string; planState: string }

/** Every way a date might be typed: 7 Dec, 07 Dec 2026, December 2026, 2026-12-07. */
const dateWords = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
  return `${iso.slice(0, 10)} ${f({ day: 'numeric', month: 'short' })} ${f({ day: '2-digit', month: 'short', year: 'numeric' })} ${f({ month: 'long', year: 'numeric' })}`
}

/** The state as one plain phrase, the way the members table writes it. */
const stateText = (b: BillWithLines) => (b.status === 'DUE' && Number(b.amount_paid) > 0 ? `${formatINR(left(b))} left` : (STATUS_LABEL[b.status] ?? b.status))
const dotOf = (b: BillWithLines) => (b.status === 'PAID' ? 'bg-[var(--success)]' : b.status === 'DUE' ? 'bg-[var(--warning,#f5b400)]' : 'bg-muted-foreground')

const col = createColumnHelper<Row>()
const round = 'grid size-10 shrink-0 place-items-center rounded-full bg-white text-black shadow-[0_0_0_1px_rgba(0,0,0,0.12)] transition-[transform,background-color] duration-200 hover:bg-[#e7e7e7] active:scale-95 motion-reduce:active:scale-100'

/** Download, WhatsApp and Send for one bill. WhatsApp and Send open the phone's share sheet where there is one. */
function BillActions({ b }: { b: Row }) {
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn() }
  return (
    <span className="flex items-center justify-end gap-2">
      <button type="button" title="Send on WhatsApp" aria-label={`Send bill ${b.invoice_number} on WhatsApp`} onClick={stop(() => (normalizeIndianPhone(b.phone) ? void sendBill(b) : toast({ tone: 'info', title: 'No phone number saved', body: `Add a number to ${b.name}'s details to send on WhatsApp.` })))} className={round}>
        <WhatsappLogo size={24} weight="fill" color="#25D366" aria-hidden="true" />
      </button>
      <button type="button" title="Download PDF" aria-label={`Download bill ${b.invoice_number} as PDF`} onClick={stop(() => void downloadBill(b))} className={round}>
        <DownloadSimple size={20} weight="bold" aria-hidden="true" />
      </button>
      <button type="button" title="Send by e-mail or another app" aria-label={`Send bill ${b.invoice_number} by e-mail or another app`} onClick={stop(() => void shareBill(b, b.email))} className={round}>
        <PaperPlaneTilt size={20} weight="fill" aria-hidden="true" />
      </button>
    </span>
  )
}

function SortHead({ label, sorted, onClick, right }: { label: string; sorted: false | 'asc' | 'desc'; onClick: (e: unknown) => void; right?: boolean }) {
  const Icon = sorted === 'asc' ? CaretUp : sorted === 'desc' ? CaretDown : CaretUpDown
  return (
    <button type="button" onClick={onClick} className={`-mx-1 inline-flex items-center gap-1 rounded-md px-1 font-bold hover:text-muted-foreground ${right ? 'flex-row-reverse' : ''}`}>
      {label}
      <Icon size={14} aria-hidden="true" className={sorted ? '' : 'opacity-50'} />
    </button>
  )
}

const iconBtn = 'grid size-11 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-foreground/10 aria-pressed:bg-foreground/15'

/** One bill opened in its own window: the bill as it was sent. What can be done with it is a row of icons at the top right
 *  (for the owner: edit, void, reopen); sending, printing and recording a payment are labelled buttons under the bill. */
function BillWindow({ b, owner, base, onClose }: { b: Row; owner: boolean; base: string; onClose: () => void }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<BillMode | null>(null)
  const act = (m: BillMode, label: string, icon: ReactNode, danger = false) => (
    <button key={m} type="button" title={label} aria-label={label} aria-pressed={mode === m} onClick={() => setMode(mode === m ? null : m)} className={`${iconBtn} ${danger ? '!text-[var(--danger)]' : ''}`}>{icon}</button>
  )
  // Top right: only what changes the bill itself (owner). Everything else is a labelled button under the bill.
  const actions = (
    <>
      {owner && b.status === 'DUE' && act('edit', 'Edit pay-by date and note', <PencilSimple size={22} aria-hidden="true" />)}
      {owner && b.status === 'DUE' && Number(b.amount_paid) === 0 && act('void', 'Void bill', <Prohibit size={22} aria-hidden="true" />, true)}
      {owner && b.status === 'VOID' && act('reopen', 'Reopen bill', <ArrowCounterClockwise size={22} aria-hidden="true" />)}
    </>
  )
  const pill = 'inline-flex h-11 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold'
  const footer = (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
      <button type="button" onClick={() => (normalizeIndianPhone(b.phone) ? void sendBill(b) : toast({ tone: 'info', title: 'No phone number saved', body: `Add a number to ${b.name}'s details to send on WhatsApp.` }))} className={pill}>
        <WhatsappLogo size={20} weight="fill" aria-hidden="true" />WhatsApp
      </button>
      <button type="button" onClick={() => void downloadBill(b)} className={pill}><DownloadSimple size={20} aria-hidden="true" />Download</button>
      <button type="button" onClick={() => void shareBill(b, b.email)} className={pill}><PaperPlaneTilt size={20} aria-hidden="true" />Send</button>
      <button type="button" onClick={() => navigate(`${base}/invoices/${b.id}/print`)} className={pill}><Printer size={20} aria-hidden="true" />Print</button>
      {b.status === 'DUE' && (
        <button type="button" aria-pressed={mode === 'pay'} onClick={() => setMode(mode === 'pay' ? null : 'pay')} className="col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground sm:order-last">
          <CurrencyInr size={20} aria-hidden="true" />Record payment
        </button>
      )}
    </div>
  )
  return (
    <Sheet open onClose={onClose} title={`Bill ${b.invoice_number}`} size="lg" actions={actions} footer={footer}>
      <div className="flex flex-col gap-3">
        <BillPreview bill={b} />
        {b.status === 'VOID' && b.void_reason && <p className="text-sm text-muted-foreground">Voided: {b.void_reason}</p>}
        {mode && <BillForm key={`${b.status}-${b.amount_paid}-${mode}`} bill={b} mode={mode} onClose={() => setMode(null)} />}
      </div>
    </Sheet>
  )
}

/** Every bill in one table, with one search box for anything about the bill or its member. A bill and a new bill each open in their own window on this page. Shared by owner and front desk. */
export default function BillsPage() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const base = pathname.startsWith('/reception') ? '/reception' : '/owner'
  const owner = base === '/owner'
  const bills = useAllInvoices()
  const directory = useMemberDirectory()
  const [params, setParams] = useSearchParams()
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

  const data = useMemo(() => (status === 'all' ? rows : rows.filter((b) => b.status === status)), [rows, status])
  const outstanding = rows.reduce((s, b) => s + left(b), 0)
  const open = openId ? rows.find((b) => b.id === openId) ?? null : null

  const columns = useMemo(() => [
    col.accessor('name', { id: 'name', header: ({ column }) => <SortHead label="Member" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} /> }),
    col.accessor('phone', { id: 'phone', enableSorting: false, header: () => 'Phone' }),
    col.accessor('planEnd', { id: 'planEnd', header: ({ column }) => <SortHead label="Plan ends" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} /> }),
    col.accessor('issued_on', { id: 'issued_on', header: ({ column }) => <SortHead label="Bill" sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} /> }),
    col.accessor('status', { id: 'status', enableSorting: false, header: () => 'State' }),
    col.accessor((b) => Number(b.total), { id: 'total', header: ({ column }) => <div className="flex justify-end"><SortHead label="Total" right sorted={column.getIsSorted()} onClick={column.getToggleSortingHandler()!} /></div> }),
    col.display({ id: 'actions', header: () => <span className="block text-right">Send</span> }),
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
  const pageRows = table.getRowModel().rows.map((r) => r.original)
  const openBill = (id: string) => setView({ bill: id, new: null })

  const cell = (b: Row, id: string): ReactNode => {
    switch (id) {
      case 'name':
        return (
          <span className="flex min-w-0 items-center gap-3">
            <span className="relative">
              <Avatar name={b.name} />
              <span aria-hidden="true" className={`absolute bottom-0 right-0 size-3 rounded-full border-2 border-background ${dotOf(b)}`} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-bold">{b.name}</span>
              <span className="block truncate text-sm text-muted-foreground">{b.email || b.phone}</span>
            </span>
          </span>
        )
      case 'phone': return b.phone ? <span className="tabular-nums">{b.phone}</span> : <span className="text-muted-foreground">Not saved</span>
      case 'planEnd': return b.planEnd ? <span className="block"><span className="tabular-nums">{shortDate(b.planEnd)}</span><span className="block truncate text-sm text-muted-foreground">{b.plan}</span></span> : <span className="text-muted-foreground">No plan</span>
      case 'issued_on': return <span className="block"><span className="whitespace-nowrap font-mono text-sm">{b.invoice_number}</span><span className="block text-sm text-muted-foreground tabular-nums">{shortDate(b.issued_on)}</span></span>
      case 'status': return <BillStateTag status={b.status} label={stateText(b)} />
      case 'total': return <span className="block text-right"><Amount value={formatINR(Number(b.total))} /></span>
      default: return <BillActions b={b} />
    }
  }
  const hide = (id: string) => (id === 'phone' ? 'max-xl:hidden' : '')

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl font-black">Bills</h1>
        <div className="flex items-end gap-4">
          <div className="text-right max-md:hidden">
            <p className="whitespace-nowrap text-xs text-muted-foreground">Left to collect</p>
            <p className="text-lg font-semibold tabular-nums">{formatINR(outstanding)}</p>
          </div>
          <AddAction label="New bill" text="New bill" onClick={() => navigate(newBillPath(pathname))} />
        </div>
      </div>

      <DataToolbar
        search={q}
        onSearch={setQ}
        placeholder="Search name, email, plan end…"
        status={{ value: status, onChange: (v) => { setStatus(v as Status); setPagination((p) => ({ ...p, pageIndex: 0 })) }, options: [
          { value: 'all', label: 'All', count: rows.length },
          { value: 'DUE', label: 'Due', count: rows.filter((b) => b.status === 'DUE').length },
          { value: 'PAID', label: 'Paid', count: rows.filter((b) => b.status === 'PAID').length },
          { value: 'VOID', label: 'Void', count: rows.filter((b) => b.status === 'VOID').length },
        ] }}
        columns={[['phone', 'Phone'], ['planEnd', 'Plan ends'], ['issued_on', 'Bill'], ['status', 'State'], ['total', 'Total']].map(([id, label]) => ({ id, label, visible: table.getColumn(id)?.getIsVisible() ?? true, onToggle: (v: boolean) => table.getColumn(id)?.toggleVisibility(v) }))}
        action={<p className="text-xs text-muted-foreground"><span className="font-semibold tabular-nums text-foreground">{shown}</span> {shown === 1 ? 'bill' : 'bills'}<span className="md:hidden"> · <span className="font-semibold tabular-nums text-foreground">{formatINR(outstanding)}</span> left to collect</span></p>}
      />

      <QueryList skeleton={<TableSkeleton toolbar={false} phoneList cols={6} />} query={bills} emptyTitle="No bills yet">
        {() => (
          <>
            {/* Desktop and tablet: the shared table, the same frame as every other table. */}
            <div className="hidden md:block">
              <div className={TABLE_FRAME}>
                <Table>
                  <caption className="sr-only">Bills</caption>
                  <TableHeader>
                    {table.getHeaderGroups().map((g) => (
                      <TableRow key={g.id} className="hover:bg-transparent">
                        {g.headers.map((h) => (
                          <TableHead key={h.id} className={`h-11 whitespace-nowrap ${hide(h.column.id)}`}>
                            {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                          </TableHead>
                        ))}
                      </TableRow>
                    ))}
                  </TableHeader>
                  <TableBody>
                    {table.getRowModel().rows.map((r) => (
                      <TableRow key={r.id} onClick={() => openBill(r.original.id)} data-state={r.original.id === openId ? 'selected' : undefined} className="cursor-pointer">
                        {r.getVisibleCells().map((c, i) => (
                          <TableCell key={c.id} className={`${c.column.id === 'total' ? 'w-28' : ''} ${hide(c.column.id)}`}>
                            {i === 0 ? (
                              <button type="button" aria-label={`Open bill ${r.original.invoice_number} for ${r.original.name}`} className="block w-full min-w-0 text-left">{cell(r.original, c.column.id)}</button>
                            ) : cell(r.original, c.column.id)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                    {shown === 0 && (
                      <TableRow><TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">{q ? 'No bill matches that search' : 'No bills here'}</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Phones: one row per bill with the three send icons under it. */}
            <div className="md:hidden">
              <ListCard empty={shown ? undefined : q ? 'No bill matches that search' : 'No bills here'} pageSize={0}>
                {pageRows.map((b) => (
                  <CompactRow
                    key={b.id}
                    avatar={<Avatar name={b.name} />}
                    title={<button type="button" onClick={() => openBill(b.id)} className="text-left">{b.name}</button>}
                    meta={`${b.invoice_number} · ${shortDate(b.issued_on)} · ${stateText(b)}`}
                    value={<Amount value={formatINR(Number(b.total))} />}
                    below={<BillActions b={b} />}
                  />
                ))}
              </ListCard>
            </div>

            <DataPagination
              page={pagination.pageIndex}
              pageSize={pagination.pageSize}
              total={table.getFilteredRowModel().rows.length}
              onPage={(p) => table.setPageIndex(p)}
              onPageSize={(n) => table.setPagination({ pageIndex: 0, pageSize: n })}
            />
          </>
        )}
      </QueryList>

      {open && <BillWindow key={open.id} b={open} owner={owner} base={base} onClose={() => setView({ bill: null })} />}
    </>
  )
}
