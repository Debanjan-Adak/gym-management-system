import { Clock } from '@phosphor-icons/react'
import { useState } from 'react'
import { Block, DotColumns } from '@/components/kit'
import { Dropdown } from '@/components/shared/Dropdown'
import { useWide } from '@/lib/useWide'
import { useUtilization } from './api'

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
] as const
type Days = (typeof PERIODS)[number]['value']

/** Busy hours on the Overview: the busiest hour as the figure, the average count by hour as dot columns. A phone gets the
 *  hour alone, as a small tile. */
export function BusyHoursTile({ className = '', page = false }: { className?: string; /** On the Attendance page: blue, and it opens nothing. */ page?: boolean }) {
  const wide = useWide()
  const [days, setDays] = useState<Days>('30')
  const { data, isPending, isLoadingError: isError } = useUtilization(Number(days))

  const active = (data ?? []).filter((d) => d.avg_people > 0)
  // From one hour before the first visit to one hour after the last, never narrower than 6 am to 6 pm.
  const from = active.length ? Math.max(0, Math.min(6, active[0].hour - 1)) : 6
  const to = active.length ? Math.min(23, Math.max(18, active[active.length - 1].hour + 1)) : 18
  const rows = (data ?? []).filter((d) => d.hour >= from && d.hour <= to).map((d) => ({ hour: d.hour, people: Number(d.avg_people) }))
  const at = rows.reduce((best, r, i) => (r.people > rows[best].people ? i : best), 0)
  const busiest = active.length ? rows[at] : null

  return (
    <div className={`relative grid min-w-0 ${className}`}>
      <Block
        size={wide ? 'tall' : 'small'}
        tone={page ? 'blue' : 'ink'}
        icon={Clock}
        label="Busy hours"
        to={page ? undefined : '/owner/attendance'}
        loading={isPending && !data}
        picker={wide && <Dropdown label="Busy hours period" value={days} options={[...PERIODS]} onChange={setDays} align="right" />}
        figure={busiest ? hourLabel(busiest.hour) : '–'}
        note={isError ? 'Couldn’t load' : busiest ? `About ${Math.round(busiest.people)} inside` : 'No visits yet'}
        visual={wide && busiest && <DotColumns caption={`Average people inside by hour, last ${days} days`} data={rows.map((r) => ({ label: hourLabel(r.hour), value: Math.round(r.people) }))} highlight={at} />}
      />
    </div>
  )
}
