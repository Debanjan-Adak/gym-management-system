import { DownloadSimple, UserPlus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Block, PillBars, RowGroup } from '@/components/kit'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { downloadCsv } from '@/lib/csv'
import { useMovement, useRevenueSeries } from '../api'
import { todayIst } from '../ist'
import { ReportControls } from './ReportControls'

type Grain = 'week' | 'month'

const bucketLabel = (iso: string, grain: Grain) =>
  grain === 'month'
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : `Week of ${new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`

const bucketShort = (iso: string, grain: Grain) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', grain === 'month' ? { month: 'short', timeZone: 'UTC' } : { day: 'numeric', timeZone: 'UTC' })

/** New members, renewals and churn for each week or month, newest first. */
export function MovementReport() {
  const [grain, setGrain] = useState<Grain>('month')
  const query = useMovement(grain, 12)
  const rev = useRevenueSeries(grain, 12)
  const revenueOf = new Map((rev.data ?? []).map((r) => [r.bucket, Number(r.revenue)]))
  const paged = usePaged([...(query.data ?? [])].reverse(), 6)
  const csv = () =>
    downloadCsv(`membership-${grain}-${todayIst()}.csv`, [
      ['Period starting', 'New members', 'Renewals', 'Memberships ended', 'Not renewed', 'Churn rate (%)', 'Revenue (INR)'],
      ...(query.data ?? []).map((m) => [m.bucket, m.new_members, m.renewals, m.ended, m.churned, m.churn_rate, revenueOf.get(m.bucket) ?? 0]),
    ])
  if (query.isLoadingError) return <p role="alert" className="text-base">Couldn’t load members. <button onClick={() => query.refetch()} className="min-h-11 underline">Try again</button></p>
  return (
    <div className="flex flex-col gap-[var(--tile-gap)]">
      <ReportControls><FilterTabs<Grain> label="Period" value={grain} onChange={setGrain} tabs={[{ id: 'week', label: 'Weekly' }, { id: 'month', label: 'Monthly' }]} /></ReportControls>
      {!!query.data?.length && (
        <Block size="wide" icon={UserPlus} label="New members" figure={String(query.data[query.data.length - 1].new_members)} note={grain === 'week' ? 'This week' : 'This month'}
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
