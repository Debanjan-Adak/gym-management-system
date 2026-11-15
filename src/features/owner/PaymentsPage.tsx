import { DownloadSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { Dropdown } from '@/components/shared/Dropdown'
import { Figure as BigFigure } from '@/components/shared/Figure'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, IconAction, ListCard, ListItem, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { downloadCsv } from '@/lib/csv'
import { formatAgo, formatDate, formatINR } from '@/lib/format'
import { useDirectory, useMovement, usePayments, useRevenueSeries } from './api'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }

type Tab = 'transactions' | 'members'
type Grain = 'week' | 'month'
const GRAINS = [
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
] as const

const bucketLabel = (iso: string, grain: Grain) =>
  grain === 'month'
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : `Week of ${new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`

const dateStamp = () => new Date().toISOString().slice(0, 10)
const BTN = 'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-40'

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <p className="text-base font-extrabold">{label}</p>
      <BigFigure value={value} />
      <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{note ?? ' '}</p>
    </div>
  )
}

/** Money in and out for the current week or month. Repair costs are subtracted to give the net. */
function Accounts({ grain }: { grain: Grain }) {
  const { data } = useRevenueSeries(grain, 1)
  const row = data?.[0]
  const revenue = row ? Number(row.revenue) : null
  const repairs = row ? Number(row.repair_cost) : null
  return (
    <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <Figure label="Revenue" value={revenue === null ? 'n/a' : formatINR(revenue)} note={grain === 'week' ? 'This week' : 'This month'} />
      <Figure label="Equipment costs" value={repairs === null ? 'n/a' : formatINR(repairs)} note="Repairs and maintenance" />
      <Figure label="Net" value={revenue === null || repairs === null ? 'n/a' : formatINR(revenue - repairs)} note="Revenue minus equipment costs" />
    </div>
  )
}

function Transactions() {
  const query = usePayments()
  const directory = useDirectory()
  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  return (
    <>
      <QueryList query={query} emptyTitle="No payments recorded yet">
        {(rows) => (
          <ListCard
            title="Transactions"
            actions={
              <IconAction
                label="Export CSV"
                onClick={() =>
                  downloadCsv(`transactions-${dateStamp()}.csv`, [
                    ['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'],
                    ...rows.map((p) => [(p.paid_at ?? p.created_at).slice(0, 10), name(p.member_user_id), p.amount, p.payment_method, p.status, p.provider_reference]),
                  ])
                }
              >
                <DownloadSimple size={22} aria-hidden="true" />
              </IconAction>
            }
          >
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
        )}
      </QueryList>
    </>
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
          Export CSV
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
  const [tab, setTab] = useState<Tab>('transactions')
  const [grain, setGrain] = useState<Grain>('month')
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Payments</h1>
      <div className="mb-3">
        <Dropdown label="Period" value={grain} options={[...GRAINS]} onChange={setGrain} />
      </div>
      <Accounts grain={grain} />
      <div className="mb-4">
        <FilterTabs
          label="Payments view"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'transactions', label: 'Transactions' },
            { id: 'members', label: 'Members' },
          ]}
        />
      </div>
      {tab === 'transactions' ? <Transactions /> : <Movement grain={grain} />}
    </>
  )
}
