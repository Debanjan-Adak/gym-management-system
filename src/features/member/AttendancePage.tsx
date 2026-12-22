import { CalendarCheck, CaretDown, Clock, Fire, SignIn, Timer, Trophy } from '@phosphor-icons/react'
import { useState } from 'react'
import { Amount, Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { downloadCsv } from '@/lib/csv'
import { formatDuration, formatTime } from '@/lib/format'
import { ActivityCalendar, useStreaks } from './ActivityCalendar'
import { useMyVisitTimes, useYogaOnly } from './api'
import { monthStats, visitDate } from './attendance-stats'
import { relDay, shortDate, timeRange, todayIST } from './dates'
import { IconStrip } from './IconStrip'
import { WeekRings } from './WeekRings'
import { btn } from '@/components/shared/styles'

/** Short enough for half a phone: whole hours past one hour, else minutes. */
const span = (ms: number) => (ms >= 3_600_000 ? `${Math.round(ms / 3_600_000)} hr` : `${Math.round(ms / 60_000)} min`)
/** A visit's title: "Today", "Yesterday", else "Fri, 22 Nov". */
const visitDay = (iso: string) => {
  const r = relDay(iso)
  return r === 'today' ? 'Today' : r === 'yesterday' ? 'Yesterday' : `${new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' })} ${shortDate(iso)}`
}

export default function AttendancePage() {
  const [today] = useState(todayIST)
  const yoga = useYogaOnly()
  const [month, setMonth] = useState(today.slice(0, 7))
  const query = useMyVisitTimes()
  const visits = query.data ?? []
  const days = new Set(visits.map((v) => visitDate(v.check_in)))
  const { current, max } = useStreaks(days)
  // The tiles and the list follow the month the calendar shows: its arrows are the only date control.
  const { rows, totalMs, averageMs, change, difference } = monthStats(visits, month, today)
  const remark = month !== today.slice(0, 7) || difference == null ? null
    : difference > 0 ? 'Up on last month' : difference < 0 ? 'Behind last month' : 'Level with last month'

  const exportCsv = () =>
    downloadCsv(`visits-${month}.csv`, [
      ['Date', 'In', 'Out', 'Minutes', 'Note'],
      ...rows.map((s) => [
        visitDate(s.check_in),
        formatTime(s.check_in),
        s.check_out ? formatTime(s.check_out) : '',
        s.check_out ? Math.round((Date.parse(s.check_out) - Date.parse(s.check_in)) / 60000) : '',
        !s.check_out ? 'Inside now' : s.status === 'MANUALLY_CLOSED' ? 'Auto-closed after 12 hours' : '',
      ]),
    ])

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Attendance</h1>
      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" label="Loading attendance" />
          <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" i={1} />
        </div>
      ) : query.isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
          <p className="font-semibold">Couldn&apos;t load your visits</p>
          <button onClick={() => query.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {!yoga && (
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex items-center gap-4">
                  <p className={`dot-num leading-none ${String(current).length > 2 ? 'text-[4.5rem]' : 'text-[5.5rem]'}`} style={{ marginBlock: 0 }}>{current}</p>
                  <Fire size={String(current).length > 2 ? 64 : 80} weight="fill" className={`shrink-0 ${current > 0 ? 'flame-flicker text-[var(--visit)]' : 'text-muted-foreground'}`} aria-hidden="true" />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p className="text-xl font-semibold text-muted-foreground">streak {current === 1 ? 'day' : 'days'}</p>
                  {remark && <RowTag tone={difference! < 0 ? 'warn' : 'good'}>{remark}</RowTag>}
                </div>
              </div>
              <WeekRings days={days} />
            </div>
          )}

          <IconStrip
            columns="grid-cols-2"
            items={[
              { label: 'Total time', value: span(totalMs), Icon: Clock },
              { label: 'Visits', value: String(rows.length), Icon: CalendarCheck, change },
              { label: 'Average visit', value: span(averageMs), Icon: Timer },
              ...(yoga ? [] : [{ label: 'Best streak', value: String(max), Icon: Trophy }]),
            ]}
          />

          <ActivityCalendar month={month} onMonth={setMonth} />

          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-lg)] border bg-card px-4 font-semibold [&::-webkit-details-marker]:hidden">
              Visit list
              <CaretDown size={18} className="text-muted-foreground group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-2">
              <ListCard
                title="Visits"
                actions={rows.length > 0 && <CsvIconAction onClick={exportCsv} />}
                empty={rows.length === 0 ? 'No visits this month' : undefined}
              >
                {rows.map((s) => (
                  <CompactRow
                    key={s.check_in}
                    avatar={<Avatar><SignIn size={22} /></Avatar>}
                    title={visitDay(s.check_in)}
                    tag={!s.check_out ? <RowTag tone="good">Inside</RowTag> : undefined}
                    meta={`${timeRange(s.check_in, s.check_out)}${s.status === 'MANUALLY_CLOSED' ? ' · auto-closed' : ''}`}
                    value={s.check_out ? <Amount value={formatDuration(s.check_in, s.check_out)} /> : undefined}
                  />
                ))}
              </ListCard>
            </div>
          </details>
        </div>
      )}
    </>
  )
}
