import { useMemo, useState, type ReactNode } from 'react'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { CaretDown, CaretUp, CaretUpDown, CurrencyInr, DownloadSimple, PaperPlaneTilt, Plus, Printer, SlidersHorizontal, WhatsappLogo } from '@phosphor-icons/react'
import {
  createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { SelectField } from '@/components/shared/Field'
import { Amount, Avatar } from '@/components/shared/ListCard'
import { DataPagination } from '@/components/shared/DataTable'
import { SearchField } from '@/components/shared/SearchField'
import { BillStateTag } from '@/components/shared/StatusTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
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
import { btn, countBadge } from '@/components/shared/styles'
import { useWide } from '../owner/MemberPanel'
import { CELL, HEAD_ROW, TABLE_CARD } from '../owner/table-parts'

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

const pillText = (b: BillWithLines) => (b.status === 'DUE' && Number(b.amount_paid) > 0 ? 'Part paid' : (STATUS_LABEL[b.status] ?? b.status))

const col = createColumnHelper<Row>()

/** Open, WhatsApp, Download and Send for one bill, behind the row's "..." button. WhatsApp and Send open the phone's share sheet where there is one. */
function BillActions({ b, onOpen }: { b: Row; onOpen: () => void }) {
  return (
    <span className="flex justify-end" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <RowMenu label={`Actions for bill ${b.invoice_number}`}>
        {(close) => (
          <>
            <MenuItem onClick={() => { close(); onOpen() }}>Open bill</MenuItem>
            <MenuItem onClick={() => { close(); if (normalizeIndianPhone(b.phone)) void sendBill(b); else toast({ tone: 'info', title: 'No phone number saved', body: `Add a number to ${b.name}'s details to send on WhatsApp.` }) }}>Send on WhatsApp</MenuItem>
            <MenuItem onClick={() => { close(); void downloadBill(b) }}>Download PDF</MenuItem>
            <MenuItem onClick={() => { close(); void shareBill(b, b.email) }}>Send by e-mail or another app</MenuItem>
          </>
        )}
      </RowMenu>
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

/** One bill opened in its own window. Top: who and how much is left, in one glance. Then the bill as it was sent. Bottom: the one
 *  thing to do next (Record payment while it is due, else WhatsApp) as the big button, and the other ways to hand it over as
 *  four small labelled buttons. Changing the bill itself (owner: edit, void, reopen) sits behind the "..." at the top. */
function BillWindow({ b, owner, base, onClose }: { b: Row; owner: boolean; base: string; onClose: () => void }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<BillMode | null>(null)
  const due = b.status === 'DUE'
  const toggle = (m: BillMode) => setMode(mode === m ? null : m)
  const canEdit = owner && due
  const canVoid = owner && due && Number(b.amount_paid) === 0
  const canReopen = owner && b.status === 'VOID'
  const actions = (canEdit || canVoid || canReopen) && (
    <RowMenu label={`Change bill ${b.invoice_number}`}>
      {(close) => (
        <>
          {canEdit && <MenuItem onClick={() => { close(); toggle('edit') }}>Edit pay-by date and note</MenuItem>}
          {canVoid && <MenuItem onClick={() => { close(); toggle('void') }}>Void bill</MenuItem>}
          {canReopen && <MenuItem onClick={() => { close(); toggle('reopen') }}>Reopen bill</MenuItem>}
        </>
      )}
    </RowMenu>
  )
  const noPhone = () => toast({ tone: 'info', title: 'No phone number saved', body: `Add a number to ${b.name}'s details to send on WhatsApp.` })
  const whatsapp = () => (normalizeIndianPhone(b.phone) ? void sendBill(b) : noPhone())
  const tile = 'flex h-14 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] bg-[var(--surface-2)] text-sm font-semibold transition-colors duration-[var(--dur-fast)] hover:brightness-125 active:brightness-90'
  const footer = (
    <div className="flex w-full flex-col gap-2">
      {due ? (
        <button type="button" aria-pressed={mode === 'pay'} onClick={() => toggle('pay')} className={btn('primary', 'lg')}>
          <CurrencyInr size={22} aria-hidden="true" />Record payment
        </button>
      ) : (
        <button type="button" onClick={whatsapp} className={btn('primary', 'lg')}>
          <WhatsappLogo size={22} weight="fill" aria-hidden="true" />Send on WhatsApp
        </button>
      )}
      <div className="grid grid-cols-4 gap-2">
        <button type="button" onClick={whatsapp} className={tile}><WhatsappLogo size={22} weight="fill" aria-hidden="true" />WhatsApp</button>
        <button type="button" onClick={() => void shareBill(b, b.email)} className={tile}><PaperPlaneTilt size={22} aria-hidden="true" />Send</button>
        <button type="button" onClick={() => void downloadBill(b)} className={tile}><DownloadSimple size={22} aria-hidden="true" />PDF</button>
        <button type="button" onClick={() => navigate(`${base}/invoices/${b.id}/print`)} className={tile}><Printer size={22} aria-hidden="true" />Print</button>
      </div>
    </div>
  )
  return (
    <Sheet open onClose={onClose} title={`Bill ${b.invoice_number}`} size="lg" actions={actions || undefined} footer={footer}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-[var(--surface-2)] p-4">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{b.name}</p>
            <p className="text-sm text-muted-foreground">{shortDate(b.issued_on)}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-2xl font-black tabular-nums">{formatINR(due ? left(b) : Number(b.total))}</p>
            <div className="mt-1 flex justify-end"><BillStateTag status={b.status} label={pillText(b)} /></div>
          </div>
        </div>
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
  const [filtering, setFiltering] = useState(false)
  const wide = useWide()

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
    col.display({ id: 'actions', header: () => <span className="sr-only">Actions</span> }),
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
            <Avatar name={b.name} />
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
      default: return <BillActions b={b} onOpen={() => openBill(b.id)} />
    }
  }
  const hide = (id: string) => (id === 'phone' || id === 'planEnd' ? 'max-xl:hidden' : '')

  const count = (st: Status) => (bills.data ? String(st === 'all' ? rows.length : rows.filter((b) => b.status === st).length) : '–')
  const money = bills.data ? formatINR(outstanding) : '–'
  const tiles: { tone: Tone; label: string; figure: string; status: Status }[] = [
    { tone: 'orange', label: 'To collect', figure: money, status: 'DUE' },
    { tone: 'lilac', label: 'Due', figure: count('DUE'), status: 'DUE' },
    { tone: 'pink', label: 'Paid', figure: count('PAID'), status: 'PAID' },
    { tone: 'yellow', label: 'Void', figure: count('VOID'), status: 'VOID' },
  ]
  const pickStatus = (v: Status) => { setStatus(v); setPagination((p) => ({ ...p, pageIndex: 0 })) }
  const title = status === 'all' ? 'All bills' : `${STATUS_LABEL[status]} bills`
  const emptyText = q ? 'No bill matches that search' : rows.length === 0 ? 'No bills yet' : 'No bills here'
  const newBill = () => navigate(newBillPath(pathname))

  return (
    <>
      <PageHead title="Bills" actions={wide ? [] : [{ label: 'New bill', Icon: Plus, onClick: newBill }]} />

      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Block key={t.label} tone={t.tone} label={t.label} figure={t.figure} fit={money.length > 3 ? money : '000'} loading={bills.isPending} onOpen={() => pickStatus(t.status)} />
        ))}
      </div>

      {/* One line: what is listed, search, filter, add. */}
      <div className="mb-4 flex items-center gap-2">
        <h2 className="mr-auto min-w-0 truncate text-lg font-extrabold max-lg:hidden">{title} <span className="ml-2 tabular-nums text-muted-foreground">{bills.data ? shown : ''}</span></h2>
        <SearchField value={q} onChange={setQ} label="Search name, email, phone, plan or bill number" placeholder="Search bills" className="min-w-0 max-lg:flex-1 lg:w-80" />
        <button type="button" aria-haspopup="dialog" onClick={() => setFiltering(true)} className={btn('secondary', 'lg', 'max-sm:size-12 max-sm:px-0')}>
          <SlidersHorizontal size={20} weight="bold" aria-hidden="true" /><span className="max-sm:sr-only">Filter</span>{status !== 'all' && <span className={countBadge}>1</span>}
        </button>
        {wide && <button type="button" aria-label="New bill" onClick={newBill} className={btn('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />New bill</button>}
      </div>

      <Sheet open={filtering} onClose={() => setFiltering(false)} title="Filter bills">
        <div className="flex flex-col gap-4">
          <SelectField label="Status" value={status} onChange={(e) => pickStatus(e.target.value as Status)}>
            {([['all', 'All'], ['DUE', 'Due'], ['PAID', 'Paid'], ['VOID', 'Void']] as [Status, string][]).map(([value, label]) => <option key={value} value={value}>{label} ({count(value)})</option>)}
          </SelectField>
          {wide && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-base font-bold">Table columns</legend>
              <div className="flex flex-wrap gap-2">
                {[['phone', 'Phone'], ['planEnd', 'Plan ends'], ['issued_on', 'Bill'], ['status', 'State'], ['total', 'Total']].map(([id, label]) => {
                  const on = table.getColumn(id)?.getIsVisible() ?? true
                  return <button key={id} type="button" aria-pressed={on} onClick={() => table.getColumn(id)?.toggleVisibility(!on)} className={btn(on ? 'primary' : 'secondary', 'sm')}>{label}</button>
                })}
              </div>
            </fieldset>
          )}
        </div>
      </Sheet>

      <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={6} /> : <RowGroup title={title} loading skeletonRows={5} />} query={bills} emptyTitle="No bills yet">
        {() => (
          <>
            {wide ? (
              <div className={TABLE_CARD}>
                <Table>
                  <caption className="sr-only">Bills</caption>
                  <TableHeader>
                    {table.getHeaderGroups().map((g) => (
                      <TableRow key={g.id} className={`${HEAD_ROW} hover:bg-transparent`}>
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
                      <TableRow key={r.id} onClick={() => openBill(r.original.id)} data-state={r.original.id === openId ? 'selected' : undefined} className="group/row cursor-pointer">
                        {r.getVisibleCells().map((c, i) => (
                          <TableCell key={c.id} className={`${CELL} ${c.column.id === 'total' ? 'w-28' : ''} ${c.column.id === 'actions' ? 'w-16' : ''} ${hide(c.column.id)}`}>
                            {i === 0 ? (
                              <button type="button" aria-label={`Open bill ${r.original.invoice_number} for ${r.original.name}`} className="block min-h-11 w-full min-w-0 text-left">{cell(r.original, c.column.id)}</button>
                            ) : cell(r.original, c.column.id)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                    {shown === 0 && (
                      <TableRow><TableCell colSpan={columns.length} className="h-24 text-center text-base text-muted-foreground">{emptyText}</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            ) : (
              // Phones: one row per bill; tapping it opens the bill, with send, print and payment there.
              <RowGroup title={title} count={shown} empty={emptyText}>
                {pageRows.map((b) => (
                  <Row
                    key={b.id}
                    avatar={<Avatar name={b.name} />}
                    title={b.name}
                    line={`${formatINR(Number(b.total))} · ${shortDate(b.issued_on)}`}
                    status={{ label: pillText(b), tone: b.status === 'PAID' ? 'good' : b.status === 'DUE' ? 'warn' : 'neutral' }}
                    onClick={() => openBill(b.id)}
                  />
                ))}
              </RowGroup>
            )}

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
