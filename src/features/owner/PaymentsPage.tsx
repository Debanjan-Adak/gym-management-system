import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { DownloadSimple, Target } from '@phosphor-icons/react'
import { Block, PageHead, PillBars, Row, RowGroup, SplitBar } from '@/components/kit'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { dialable } from '@/components/shared/ContactIcons'
import { Sheet } from '@/components/shared/Sheet'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { Avatar, Pager, RowTag, usePaged } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { DataToolbar } from '@/components/shared/DataTable'
import { Dropdown } from '@/components/shared/Dropdown'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { useDirectory, useMovement, useRevenueSeries } from './api'
import { useFinanceMonthly, useFinanceSummary, usePaymentsInRange, type Range } from './finance-api'
import { ExpensesList } from './finance/ExpensesList'
import { usePeriod } from './finance/period'
import { PeriodDates, PeriodMenu } from './finance/PeriodPicker'
import { ProfitChart, TargetForm } from './finance/ProfitChart'
import { todayIst } from './ist'
import { btn } from '@/components/shared/styles'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }

type Tab = 'payments' | 'expenses' | 'members'
const TABS: Tab[] = ['payments', 'expenses', 'members']
type Grain = 'week' | 'month'

const bucketLabel = (iso: string, grain: Grain) =>
  grain === 'month'
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : `Week of ${new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`

const bucketShort = (iso: string, grain: Grain) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', grain === 'month' ? { month: 'short', timeZone: 'UTC' } : { day: 'numeric', timeZone: 'UTC' })

const dateStamp = () => new Date().toISOString().slice(0, 10)

/** Net is the hero, with this month's collection goal as one bar inside it; revenue, expenses and the average
 *  payment are small blocks that open their lists. */
function Accounts({ range, open }: { range: Range; open: (t: Tab) => void }) {
  const { data, isError, isPending, refetch } = useFinanceSummary(range)
  const monthly = useFinanceMonthly(12)
  const [editing, setEditing] = useState(false)
  const thisMonth = `${todayIst().slice(0, 7)}-01`
  const cur = monthly.data?.find((m) => m.month === thisMonth)
  const target = cur?.target ?? null
  const collected = cur?.collected ?? 0

  const v = (n: number | undefined) => (data === undefined || n === undefined ? '–' : formatINR(n))
  const revenue = v(data?.collected)
  const expenses = v(data ? data.equipment + data.other : undefined)
  const net = v(data?.net)
  const average = data && data.payments > 0 ? formatINR(Math.round(data.collected / data.payments)) : '–'
  // One size for the small blocks: the longest of their figures sets it.
  const fit = [revenue, expenses, average].reduce((a, b) => (b.length > a.length ? b : a))
  const loss = !!data && data.net < 0

  const note = target !== null ? `Goal ${formatINR(target)}` : 'Revenue minus expenses'

  return (
    <>
      {isError && <p role="alert" className="mb-2 text-base">Couldn’t load totals. <button onClick={() => refetch()} className="min-h-11 underline">Try again</button></p>}
      {monthly.isError && <p role="alert" className="mb-2 text-base">Couldn’t load the goal. <button onClick={() => monthly.refetch()} className="min-h-11 underline">Try again</button></p>}
      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
        <Block
          tone="orange" size="hero" label={loss ? 'Loss' : 'Profit'} figure={net} loading={isPending} note={note}
          action={monthly.data ? { label: target === null ? 'Set a goal' : 'Change goal', Icon: Target, onClick: () => setEditing(true) } : undefined}
          visual={target !== null && target > 0 ? <SplitBar label="This month’s goal" total={target} segments={[{ label: 'Collected', value: collected, text: formatINR(collected) }]} /> : undefined}
        />
        <Block label="Revenue" figure={revenue} fit={fit} loading={isPending} onOpen={() => open('payments')} className="max-lg:[--fig-cap:1.5rem]" />
        <Block label="Expenses" figure={expenses} fit={fit} loading={isPending} onOpen={() => open('expenses')} className="max-lg:[--fig-cap:1.5rem]" />
        <Block label="Average payment" figure={average} fit={fit} loading={isPending} onOpen={() => open('payments')} className="max-lg:col-span-2 max-lg:[--fig-cap:1.5rem]" />
      </div>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Monthly goal">
        <TargetForm key={String(target ?? '')} month={thisMonth} current={target} onSaved={() => setEditing(false)} />
      </Sheet>
    </>
  )
}

const METHOD: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
type PayRow = NonNullable<ReturnType<typeof usePaymentsInRange>['data']>[number]

function StatusDot({ s }: { s: string }) {
  return <RowTag tone={s === 'SUCCESS' ? 'good' : s === 'PENDING' ? 'warn' : 'bad'}>{STATUS[s] ?? s}</RowTag>
}

/** The payments in the chosen period, like the Corbel orders queue: a status switch with counts, method chips and a
 *  search, then a table on PC (rows on phones). Tapping a payment opens its details. */
function Payments({ range, label }: { range: Range; label: string }) {
  const navigate = useNavigate()
  const query = usePaymentsInRange(range)
  const directory = useDirectory()
  const name = (id: string) => { const p = directory.data?.get(id); return p?.full_name ?? p?.email ?? 'Member' }
  const [status, setStatus] = useState<'all' | 'SUCCESS' | 'PENDING' | 'FAILED'>('all')
  const [method, setMethod] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<PayRow | null>(null)
  const phone = open ? dialable(directory.data?.get(open.member_user_id)?.phone) : null
  const rows = query.data ?? []
  const count = (st: string) => rows.filter((p) => st === 'all' || p.status === st).length
  const methods = [...new Set(rows.map((p) => p.payment_method))]
  const needle = q.trim().toLowerCase()
  const shown = rows.filter((p) =>
    (status === 'all' || p.status === status) && (method === 'all' || p.payment_method === method) &&
    (!needle || `${name(p.member_user_id)} ${p.provider_reference ?? ''}`.toLowerCase().includes(needle)))
  const paged = usePaged(shown)
  const csv = () => downloadCsv(`payments-${range.from}-to-${range.to}.csv`, [
    ['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'],
    ...shown.map((p) => [(p.paid_at ?? p.created_at).slice(0, 10), name(p.member_user_id), p.amount, p.payment_method, p.status, p.provider_reference]),
  ])

  if (query.isPending) return <ListSkeleton rows={5} label="Loading payments" />
  if (query.isError) return <p role="alert" className="text-base">Couldn’t load payments. <button onClick={() => query.refetch()} className="min-h-11 underline">Try again</button></p>

  const none = rows.length === 0 ? `No payments for ${label}` : 'No matching payments'
  const pager = <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />

  return (
    <>
      <DataToolbar
        search={q}
        onSearch={setQ}
        placeholder="Member or reference"
        status={{ value: status, onChange: (v) => setStatus(v as typeof status), options: [
          { value: 'all', label: 'All', count: count('all') },
          { value: 'SUCCESS', label: 'Paid', count: count('SUCCESS') },
          { value: 'PENDING', label: 'Pending', count: count('PENDING') },
          { value: 'FAILED', label: 'Failed', count: count('FAILED') },
        ] }}
        filters={<Dropdown label="Method" value={method} onChange={setMethod} options={[{ value: 'all', label: 'All methods' }, ...methods.map((m) => ({ value: m, label: METHOD[m] ?? m }))]} />}
        action={shown.length > 0 ? <CsvIconAction onClick={csv} /> : undefined}
      />

      {/* PC: a table. */}
      <div className="kit-tone-ink kit-card hidden rounded-[var(--radius-lg)] p-4 lg:block">
        <h2 className="flex min-h-12 items-center text-lg font-extrabold">Transactions<span className="kit-note ml-2 tabular-nums">{shown.length}</span></h2>
        {shown.length === 0 ? <p className="kit-note py-4 text-base">{none}</p> : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Member</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-16"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((p) => (
                <TableRow key={p.id} tabIndex={0} onClick={() => setOpen(p)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(p) } }} className="cursor-pointer">
                  <TableCell><span className="flex items-center gap-3"><Avatar name={name(p.member_user_id)} /><b className="font-semibold">{name(p.member_user_id)}</b></span></TableCell>
                  <TableCell className="text-muted-foreground">{shortDate(p.paid_at ?? p.created_at)} · {shortAgo(p.paid_at ?? p.created_at)}</TableCell>
                  <TableCell>{METHOD[p.payment_method] ?? p.payment_method}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatINR(p.amount)}</TableCell>
                  <TableCell><StatusDot s={p.status} /></TableCell>
                  <TableCell className="w-16 text-right" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <RowMenu label={`Actions for ${name(p.member_user_id)}'s payment`}>
                      {(close) => (
                        <>
                          <MenuItem onClick={() => { close(); setOpen(p) }}>Payment details</MenuItem>
                          <MenuItem onClick={() => { close(); navigate(`/owner/members/${p.member_user_id}?tab=money`) }}>Open member's payments</MenuItem>
                        </>
                      )}
                    </RowMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {pager}
      </div>

      {/* Phones: rows. Tapping one opens its details, with call and WhatsApp there. */}
      <div className="lg:hidden">
        <RowGroup title="Transactions" count={shown.length} empty={none}>
          {paged.rows.map((p) => (
            <Row key={p.id} onClick={() => setOpen(p)} avatar={<Avatar name={name(p.member_user_id)} />} title={name(p.member_user_id)} truncate
              line={`${formatINR(p.amount)} · ${shortDate(p.paid_at ?? p.created_at)}`}
              status={{ label: STATUS[p.status] ?? p.status, tone: p.status === 'SUCCESS' ? 'good' : p.status === 'PENDING' ? 'warn' : 'bad' }} />
          ))}
        </RowGroup>
        {pager}
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? formatINR(open.amount) : 'Payment'}>
        {open && (
          <dl className="grid gap-4">
            <div className="flex items-center gap-3"><Avatar name={name(open.member_user_id)} /><div><dt className="sr-only">Member</dt><dd className="font-bold">{name(open.member_user_id)}</dd><dd className="text-sm text-muted-foreground">{shortDate(open.paid_at ?? open.created_at)} · {shortAgo(open.paid_at ?? open.created_at)}</dd></div></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-[0.8125rem] text-muted-foreground">Method</dt><dd className="mt-1 font-semibold">{METHOD[open.payment_method] ?? open.payment_method}</dd></div>
              <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-[0.8125rem] text-muted-foreground">Status</dt><dd className="mt-1"><StatusDot s={open.status} /></dd></div>
            </div>
            <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-[0.8125rem] text-muted-foreground">Reference</dt><dd className="mt-1 break-all font-semibold">{open.provider_reference ?? 'None given'}</dd></div>
            <Link to={`/owner/members/${open.member_user_id}?tab=money`} className={btn('primary', 'lg')}>Open member's payments</Link>
            {phone && (
              <div className="grid grid-cols-2 gap-2">
                <a href={`tel:${phone}`} className={btn('secondary', 'lg')}>Call</a>
                <a href={`https://wa.me/${phone.replace('+', '')}`} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'lg')}>WhatsApp</a>
              </div>
            )}
          </dl>
        )}
      </Sheet>
    </>
  )
}

/** New members, renewals and churn for each week or month, newest first. */
function Movement({ grain }: { grain: Grain }) {
  const query = useMovement(grain, 12)
  const rev = useRevenueSeries(grain, 12)
  const revenueOf = new Map((rev.data ?? []).map((r) => [r.bucket, Number(r.revenue)]))
  const paged = usePaged([...(query.data ?? [])].reverse(), 6)
  const csv = () =>
    downloadCsv(`membership-${grain}-${dateStamp()}.csv`, [
      ['Period starting', 'New members', 'Renewals', 'Memberships ended', 'Not renewed', 'Churn rate (%)', 'Revenue (INR)'],
      ...(query.data ?? []).map((m) => [m.bucket, m.new_members, m.renewals, m.ended, m.churned, m.churn_rate, revenueOf.get(m.bucket) ?? 0]),
    ])
  if (query.isError) return <p role="alert" className="text-base">Couldn’t load members. <button onClick={() => query.refetch()} className="min-h-11 underline">Try again</button></p>
  return (
    <div className="flex flex-col gap-[var(--tile-gap)]">
      {!!query.data?.length && (
        <Block size="wide" label="New members" figure={String(query.data[query.data.length - 1].new_members)} note={grain === 'week' ? 'This week' : 'This month'}
          visual={<PillBars caption="New members by period" data={query.data.map((m) => ({ label: bucketShort(m.bucket, grain), value: m.new_members }))} />} />
      )}
      <RowGroup title="By period" loading={query.isPending} empty="Nothing yet"
        action={query.data?.length ? { label: 'Export CSV', Icon: DownloadSimple, onClick: csv } : undefined}>
        {paged.rows.map((m) => (
          <li key={m.bucket} className="py-2">
            <p className="text-base font-bold">{bucketLabel(m.bucket, grain)}</p>
            <p className="kit-note text-base">{m.new_members} new · {m.renewals} renewed · {m.ended} ended · {m.churned} not renewed · {m.churn_rate === null ? '–' : `${m.churn_rate}%`} churn</p>
          </li>
        ))}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )
}

export default function PaymentsPage() {
  const period = usePeriod()
  const rawTab = period.params.get('tab') as Tab | null
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : 'payments'
  const setTab = (t: Tab) => period.update({ tab: t })
  const list = useRef<HTMLDivElement>(null)
  // A block opens its list: pick the tab and bring it into view.
  const open = (t: Tab) => { setTab(t); list.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  return (
    <>
      <PageHead title="Payments" avatar={<PeriodMenu period={period} />} />
      <PeriodDates period={period} />
      <Accounts range={period.range} open={open} />
      <ProfitChart />

      <div ref={list} className="mb-4 mt-8 scroll-mt-4 overflow-x-auto">
        <FilterTabs
          label="Payments view"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'payments', label: 'Payments' },
            { id: 'expenses', label: 'Expenses' },
            { id: 'members', label: 'Members' },
          ]}
        />
      </div>
      {tab === 'payments' && <Payments range={period.range} label={period.label} />}
      {tab === 'expenses' && <ExpensesList range={period.range} label={period.label} />}
      {tab === 'members' && <Movement grain={period.kind === 'week' ? 'week' : 'month'} />}
    </>
  )
}
