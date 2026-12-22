import { useMemo, useState, type ReactNode } from 'react'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { CaretDown, CaretUp, CaretUpDown, CurrencyInr, Plus, WhatsappLogo } from '@phosphor-icons/react'
import {
  createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { Block, PageHead, Row, RowGroup, SplitBar } from '@/components/kit'
import { Amount, Avatar } from '@/components/shared/ListCard'
import { DataPagination, DataToolbar } from '@/components/shared/DataTable'
import { BillStateTag } from '@/components/shared/StatusTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { dateWords } from '@/lib/date-words'
import { formatINR } from '@/lib/format'
import { normalizeIndianPhone } from '@/lib/contact'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { downloadBill, sendBill, shareBill } from './bill-share'
import { BillPreview } from './BillPreview'
import { useAllInvoices, type BillWithLines } from './billing-api'
import { BillForm, type BillMode } from './InvoicesPanel'
import { openNewBill } from './windows'
import { classLabel, useMemberDirectory, type DirectoryRow } from './members-api'
import { btn } from '@/components/shared/styles'
import { useWide } from '../owner/MemberPanel'
import { CELL, HEAD_ROW, TABLE_CARD } from '../owner/table-parts'

type Status = 'all' | 'DUE' | 'PAID' | 'VOID'
const STATUS_LABEL: Record<string, string> = { all: 'All', DUE: 'Due', PAID: 'Paid', VOID: 'Void' }
const snap = (b: BillWithLines) => (b.billing_snapshot ?? {}) as { member_name?: string | null; member_phone?: string | null }
const left = (b: BillWithLines) => (b.status === 'DUE' ? Number(b.total) - Number(b.amount_paid) : 0)

/** A bill with its member's details, so one search box can match anything about either. */
type Row = BillWithLines & { name: string; email: string; phone: string; plan: string; planEnd: string; planState: string }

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

/** One bill in its own window: the bill itself, then one thing to do. While money is due that is taking it, and WhatsApp is the
 *  second button; once paid, WhatsApp is the only one. Everything rarer sits behind the "..." at the top. Picking an action that
 *  needs an answer (payment, void, edit, reopen) shows its form in place of the bill, so the window never holds two jobs. */
function BillWindow({ b, owner, base, onClose }: { b: Row; owner: boolean; base: string; onClose: () => void }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<BillMode | null>(null)
  const due = b.status === 'DUE'
  const hasPhone = !!normalizeIndianPhone(b.phone)
  const actions = !mode && (
    <RowMenu label={`More for bill ${b.invoice_number}`}>
      {(close) => (
        <>
          <MenuItem onClick={() => { close(); void downloadBill(b) }}>Download PDF</MenuItem>
          <MenuItem onClick={() => { close(); void navigate(`${base}/invoices/${b.id}/print`) }}>Print</MenuItem>
          <MenuItem onClick={() => { close(); void shareBill(b, b.email) }}>Send another way</MenuItem>
          {owner && due && <MenuItem onClick={() => { close(); setMode('edit') }}>Change pay-by date</MenuItem>}
          {owner && due && Number(b.amount_paid) === 0 && <MenuItem danger onClick={() => { close(); setMode('void') }}>Void bill</MenuItem>}
          {owner && b.status === 'VOID' && <MenuItem onClick={() => { close(); setMode('reopen') }}>Reopen bill</MenuItem>}
        </>
      )}
    </RowMenu>
  )
  const footer = !mode && (
    <div className="flex w-full flex-col gap-2 sm:flex-row-reverse">
      {due && <button type="button" onClick={() => setMode('pay')} className={btn('primary', 'cta', 'sm:flex-1')}><CurrencyInr weight="bold" aria-hidden="true" />Record payment</button>}
      {b.status !== 'VOID' && (hasPhone
        ? <button type="button" onClick={() => void sendBill(b)} className={btn(due ? 'secondary' : 'primary', 'cta', 'sm:flex-1')}><WhatsappLogo weight="fill" aria-hidden="true" />Send on WhatsApp</button>
        : <Link to={`${base}/members/${b.member_user_id}`} className={btn(due ? 'secondary' : 'primary', 'cta', 'sm:flex-1')}><WhatsappLogo weight="fill" aria-hidden="true" />Add their number</Link>)}
    </div>
  )
  return (
    <Sheet open onClose={onClose} title={mode ? MODE_TITLE[mode] : `Bill ${b.invoice_number}`} actions={actions || undefined} footer={footer || undefined}>
      <div className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-base text-muted-foreground">{b.name}</p>
            <p className="text-3xl font-black tabular-nums">{formatINR(due ? left(b) : Number(b.total))}</p>
          </div>
          <BillStateTag status={b.status} label={pillText(b)} />
        </div>
        {mode ? <BillForm bill={b} mode={mode} onClose={() => setMode(null)} /> : (
          <>
            <BillPreview bill={b} />
            {b.status === 'VOID' && b.void_reason && <p className="text-base text-muted-foreground">Voided: {b.void_reason}</p>}
          </>
        )}
      </div>
    </Sheet>
  )
}
const MODE_TITLE: Record<BillMode, string> = { pay: 'Record payment', edit: 'Change pay-by date', void: 'Void bill', reopen: 'Reopen bill' }

/** Every bill in one table, with one search box for anything about the bill or its member. A bill and a new bill each open in their own window on this page. Shared by owner and front desk. */
export default function BillsPage() {
  const { pathname } = useLocation()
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
  const due = rows.filter((b) => b.status === 'DUE')
  // How much of the unpaid bills has already come in.
  const partly = due.reduce((n, b) => n + Number(b.amount_paid), 0)
  const pickStatus = (v: Status) => { setStatus(v); setPagination((p) => ({ ...p, pageIndex: 0 })) }
  const title = status === 'all' ? 'All bills' : `${STATUS_LABEL[status]} bills`
  const emptyText = q ? 'No bill matches that search' : rows.length === 0 ? 'No bills yet' : 'No bills here'
  const newBill = () => openNewBill()

  return (
    <>
      <PageHead title="Bills" actions={wide ? [] : [{ label: 'New bill', Icon: Plus, onClick: newBill }]} />

      {outstanding > 0 || bills.isPending ? (
        <div className={wide ? 'mb-4 grid' : 'mb-4 grid grid-cols-2 gap-[var(--tile-gap)]'}>
          {!wide && <>
            <Block tone="orange" label="To collect" figure={money} fit={money} loading={bills.isPending} note={`${due.length} unpaid`} onOpen={() => pickStatus('DUE')} />
            <Block tone="lilac" icon={CurrencyInr} label="Part paid" figure={bills.data ? formatINR(partly) : '–'} fit={money} loading={bills.isPending} note="Already in" onOpen={() => pickStatus('DUE')} />
          </>}
          {wide && <Block tone="orange" size="wide" label="To collect" figure={money} loading={bills.isPending} note={`${due.length} unpaid ${due.length === 1 ? 'bill' : 'bills'}`}
            onOpen={() => pickStatus('DUE')} visual={partly > 0 ? (
              <SplitBar label="Unpaid bills" total={outstanding + partly} segments={[{ label: 'Paid so far', value: partly, text: formatINR(partly) }]} />
            ) : undefined} />}
        </div>
      ) : null}

      <DataToolbar
        search={q}
        onSearch={setQ}
        placeholder="Search bills"
        status={{ value: status, onChange: (v) => pickStatus(v as Status), options: (['all', 'DUE', 'PAID', 'VOID'] as Status[]).map((v) => ({ value: v, label: STATUS_LABEL[v], count: bills.data ? Number(count(v)) : undefined })) }}
        columns={[['phone', 'Phone'], ['planEnd', 'Plan ends'], ['issued_on', 'Bill'], ['status', 'State'], ['total', 'Total']].map(([id, label]) => ({ id, label, visible: table.getColumn(id)?.getIsVisible() ?? true, onToggle: (v) => table.getColumn(id)?.toggleVisibility(v) }))}
        action={wide && <button type="button" aria-label="New bill" onClick={newBill} className={btn('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />New bill</button>}
      />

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
