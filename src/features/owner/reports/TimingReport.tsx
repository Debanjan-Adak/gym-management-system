import { CalendarBlank, SignIn, SignOut, Timer } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Block, PillBars } from '@/components/kit'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { NoValue } from '@/components/shared/NoValue'
import { btn } from '@/components/shared/styles'
import { compactMinutes } from '@/lib/format'
import { useWide } from '@/lib/useWide'
import { dayBars, hourBars, hourName, middle, topBar, type HourRow, type Way } from '../arrivals'
import { useArrivals, useTimings } from '../arrivals-api'
import { addDays, clock12, todayIst } from '../ist'
import { ReportControls } from './ReportControls'
import { Loading, ReportTable, type Column } from './ReportTable'

type Days = '7' | '30' | '90'

function Hours({ rows, way }: { rows: HourRow[]; way: Way }) {
  const bars = hourBars(rows, way, useWide() ? 1 : 2)
  const top = topBar(bars)
  const came = way === 'came'
  return (
    <Block tone={came ? 'blue' : 'lilac'} size="tall" className="max-lg:col-span-2" icon={came ? SignIn : SignOut} label={came ? 'When they come' : 'When they go'}
      note={top < 0 ? 'Nothing recorded' : `Most ${came ? 'arrive' : 'leave'} at ${hourName(bars[top].hour)}`}
      visual={top >= 0 && <PillBars size="lg" caption={came ? 'Members arriving by hour' : 'Members leaving by hour'} format={(n) => `${n} ${came ? 'came' : 'left'}`} data={bars} highlight={top} />} />
  )
}

/** When members come and go: by hour, by weekday, and each member's usual times. */
export function TimingReport() {
  const [days, setDays] = useState<Days>('30')
  const to = todayIst()
  const from = addDays(to, 1 - Number(days))
  const hours = useArrivals(from, to)
  const people = useTimings(from, to)
  const wide = useWide()
  type R = NonNullable<typeof people.data>[number]
  const profile = (r: R) => `/owner/members/${r.member_user_id}`
  // An exit the system made up is not a time anyone left at, so some members have none.
  const time = (m: number | null) => (m === null ? <NoValue /> : clock12(m).toLowerCase())
  const cols: Column<R>[] = [
    { key: 'n', label: 'Member', csv: (r) => r.full_name, // On a phone the whole row is a button, so the name is plain and the link is in its window.
      show: (r) => (wide ? <Link to={profile(r)} className="font-bold hover:underline">{r.full_name || 'Member'}</Link> : r.full_name || 'Member') },
    { key: 'i', label: 'Comes at', csv: (r) => clock12(r.usual_in), show: (r) => time(r.usual_in), num: true, brief: 'end' },
    { key: 'o', label: 'Goes at', csv: (r) => (r.usual_out === null ? '' : clock12(r.usual_out)), show: (r) => time(r.usual_out), num: true },
    { key: 's', label: 'Stays', csv: (r) => r.usual_stay, show: (r) => (r.usual_stay === null ? <NoValue /> : compactMinutes(r.usual_stay)), num: true },
    { key: 'v', label: 'Visits', csv: (r) => r.visits, num: true },
    { key: 'l', label: 'Visits', csv: (r) => `${r.usual_out === null ? '' : `Out ${clock12(r.usual_out).toLowerCase()}, `}${r.visits} ${r.visits === 1 ? 'visit' : 'visits'}`, brief: 'line', detail: true },
  ]
  return (
    <>
      <ReportControls>
        <FilterTabs label="Period" value={days} onChange={setDays} tabs={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: '90', label: '90 days' }]} />
      </ReportControls>
      <Loading q={hours}>
        {() => {
          const week = dayBars(hours.data!)
          const best = topBar(week)
          const stay = middle((people.data ?? []).flatMap((r) => (r.usual_stay === null ? [] : [r.usual_stay])))
          const any = week.some((d) => d.value > 0)
          return (
            <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)]">
              <Hours rows={hours.data!} way="came" />
              <Hours rows={hours.data!} way="went" />
              <Block tone="yellow" icon={CalendarBlank} label="Busiest day" figure={any ? week[best].label : '–'} note={any ? `${week[best].value} came` : 'Nobody came'} />
              <Block tone="pink" icon={Timer} label="Usual stay" loading={people.isPending} figure={stay === null ? '–' : compactMinutes(stay)} />
            </div>
          )
        }}
      </Loading>
      <Loading q={people}>{() => <ReportTable title="Usual times" columns={cols} rows={people.data!} filename={`member-timings-${from}-to-${to}.csv`} empty="Nobody came in this period"
        actions={wide ? undefined : (r) => <Link to={profile(r)} className={btn('primary', 'lg', 'w-full')}>Open profile</Link>} />}</Loading>
    </>
  )
}
