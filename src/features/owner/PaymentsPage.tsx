import { DownloadSimple } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Figure as BigFigure } from '@/components/shared/Figure'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, ListCard, ListItem, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { downloadCsv } from '@/lib/csv'
import { formatAgo, formatDate, formatINR } from '@/lib/format'
import { useDirectory, useMovement, useRevenueSeries } from './api'
import { useFinanceSummary, usePaymentsInRange, type Range } from './finance-api'
import { ExpensesList } from './finance/ExpensesList'
import { PeriodPicker } from './finance/PeriodPicker'
import { usePeriod } from './finance/period'
import { ProfitChart } from './finance/ProfitChart'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }

type Tab = 'payments' | 'expenses' | 'members'
const TABS: Tab[] = ['payments', 'expenses', 'members']
type Grain = 'week' | 'month'

const bucketLabel = (iso: string, grain: Grain) =>
  grain === 'month'
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : `Week of ${new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`

const dateStamp = () => new Date().toISOString().slice(0, 10)
const BTN = 'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-40'
const TILE = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 text-left lg:p-5'

/** A money tile: fixed-height label and footer so every figure in the row sits on one line. `fit` is the row's longest value. */
function Tile({ label, value, fit, note, onOpen, open, className = '' }: {
  label: string; value: string; fit: string; note?: ReactNode; onOpen?: () => void; open?: boolean; className?: string
}) {
  const body = (
    <>
      <p className="flex h-6 items-center text-base font-extrabold leading-none">{label}</p>
      <BigFigure value={value} fit={fit} />
      <div className="mt-2 h-12 text-xs text-[var(--text-faint)] lg:text-sm">{note}</div>
    </>
  )
  return onOpen ? (
    <button type="button" onClick={onOpen} aria-pressed={open} className={`${TILE} hover:bg-foreground/5 ${open ? 'border-foreground' : ''} ${className}`}>
      {body}
    </button>
  ) : (
    <div className={`${TILE} ${className}`}>{body}</div>
  )
}

/** Money in and out for the chosen range. Revenue and Expenses open their lists below. */
function Accounts({ range, tab, open }: { range: Range; tab: Tab; open: (t: Tab) => void }) {
  const { data, isError } = useFinanceSummary(range)
  const v = (n: number | undefined) => (data === undefined || n === undefined ? 'n/a' : formatINR(n))
  const revenue = v(data?.collected)
  const expenses = v(data ? data.equipment + data.other : undefined)
  const net = v(data?.net)
  const fit = [revenue, expenses, net].reduce((a, b) => (b.length > a.length ? b : a), '')
  return (
    <>
      {isError && <p role="alert" className="mb-2 text-sm text-muted-foreground">Couldn't load the totals.</p>}
      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
        <Tile
          label="Revenue"
          value={revenue}
          fit={fit}
          open={tab === 'payments'}
          onOpen={() => open('payments')}
          note={data ? `${data.payments} ${data.payments === 1 ? 'payment' : 'payments'} · tap to see` : undefined}
        />
        <Tile
          label="Expenses"
          value={expenses}
          fit={fit}
          open={tab === 'expenses'}
          onOpen={() => open('expenses')}
          note={data ? `Equipment ${formatINR(data.equipment)} · Other ${formatINR(data.other)}` : undefined}
        />
        <Tile
          label="Net"
          value={net}
          fit={fit}
          className="col-span-2 lg:col-span-1"
          note={data ? (data.refunds > 0 ? `Revenue minus ${formatINR(data.refunds)} refunds and expenses` : 'Revenue minus expenses') : undefined}
        />
      </div>
    </>
  )
}

function Payments({ range, label }: { range: Range; label: string }) {
  const query = usePaymentsInRange(range)
  const directory = useDirectory()
  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  return (
    <QueryList query={query} emptyTitle={`No payments for ${label}`}>
      {(rows) => (
        <>
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              className={BTN}
              onClick={() =>
                downloadCsv(`payments-${range.from}-to-${range.to}.csv`, [
                  ['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'],
                  ...rows.map((p) => [(p.paid_at ?? p.created_at).slice(0, 10), name(p.member_user_id), p.amount, p.payment_method, p.status, p.provider_reference]),
                ])
              }
            >
              <DownloadSimple size={18} aria-hidden="true" />
              Export CSV (opens in Excel)
            </button>
          </div>
          <ListCard title="Payments">
            {rows.map((p) => (
              <ListItem
                key={p.id}
                avatar={<Avatar name={name(p.member_user_id)} />}
                who={name(p.member_user_id)}
                action="paid"
                target={<span className="font-dot text-xl leading-none">{formatINR(p.amount)}</span>}
                aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{STATUS[p.status] ?? p.status}</span>}
                date={`${formatDate(p.paid_at ?? p.created_at)} · ${p.payment_method.replace('_', ' ').toLowerCase()}`}
                ago={formatAgo(p.paid_at ?? p.created_at)}
              />
            ))}
          </ListCard>
        </>
      )}
    </QueryList>
  )
}

/** New members, renewals and churn for each week or month, newest first. */
function Movement({ grain }: { grain: Grain }) {
  const query = useMovement(grain, 12)
  const rev = useRevenueSeries(grain, 12)
  const revenueOf = new Map((rev.data ?? []).map((r) => [r.bucket, Number(r.revenue)]))
  const csv = () =>
    downloadCsv(`membership-${grain}-${dateStamp()}.csv`, [
      ['Period starting', 'New members', 'Renewals', 'Memberships ended', 'Not renewed', 'Churn rate (%)', 'Revenue (INR)'],
      ...(query.data ?? []).map((m) => [m.bucket, m.new_members, m.renewals, m.ended, m.churned, m.churn_rate, revenueOf.get(m.bucket) ?? 0]),
    ])
  return (
    <>
      <div className="mb-3 flex justify-end">
        <button type="button" className={BTN} disabled={!query.data?.length} onClick={csv}>
          <DownloadSimple size={18} aria-hidden="true" />
          Export CSV (opens in Excel)
        </button>
      </div>
      <QueryList query={query} emptyTitle="Nothing to show yet">
        {(rows) => (
          <ListCard>
            {[...rows].reverse().map((m) => (
              <ListRow key={m.bucket}>
                <RowHead
                  title={bucketLabel(m.bucket, grain)}
                  aside={<span className="font-dot text-2xl leading-none">{m.churn_rate === null ? 'n/a' : `${m.churn_rate}%`}</span>}
                  sub="Churn: memberships that ended and were not renewed"
                />
                <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                  {([
                    ['New', m.new_members],
                    ['Renewed', m.renewals],
                    ['Ended', m.ended],
                    ['Not renewed', m.churned],
                  ] as const).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-secondary px-1 py-2">
                      <dd className="font-dot text-2xl leading-none">{v}</dd>
                      <dt className="mt-1 text-[11px] text-muted-foreground">{k}</dt>
                    </div>
                  ))}
                </dl>
              </ListRow>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

export default function PaymentsPage() {
  const period = usePeriod()
  const rawTab = period.params.get('tab') as Tab | null
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : 'payments'
  const setTab = (t: Tab) => period.update({ tab: t })
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Payments</h1>
      <PeriodPicker period={period} />
      <Accounts range={period.range} tab={tab} open={setTab} />
      <div className="mb-4 overflow-x-auto">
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

      <section className="mt-8 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
        <h2 className="text-base font-extrabold">Profit by month</h2>
        <p className="mb-3 text-xs text-[var(--text-faint)] lg:text-sm">Last 12 months. Net is collected minus refunds and expenses.</p>
        <ProfitChart />
      </section>
    </>
  )
}
