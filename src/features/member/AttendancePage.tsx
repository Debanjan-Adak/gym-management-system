import { CalendarCheck, Clock, DownloadSimple, Fire, SignIn, Trophy } from '@phosphor-icons/react'
import { useState } from 'react'
import { Block, PageHead, Row, RowGroup, WeekDots } from '@/components/kit'
import { btn, tagCls } from '@/components/shared/styles'
import { downloadCsv } from '@/lib/csv'
import { formatDuration, formatTime } from '@/lib/format'
import { ActivityCalendar, useStreaks, useWeekDays } from './ActivityCalendar'
import { useMyVisitTimes, useYogaOnly } from './api'
import { monthStats, visitDate, weekOf } from './attendance-stats'
import { relDay, shortDate, timeRange, todayIST } from './dates'

/** Short enough for a card: whole hours past one hour, else minutes. */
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
  const [all, setAll] = useState(false)
  const query = useMyVisitTimes()
  const visits = query.data ?? []
  const days = new Set(visits.map((v) => visitDate(v.check_in)))
  const { current, max } = useStreaks(days)
  const week = useWeekDays(days)
  // The cards and the list follow the month the calendar shows: its arrows are the only date control.
  const { rows, totalMs, averageMs, difference } = monthStats(visits, month, today)
  const remark = month !== today.slice(0, 7) || difference == null ? null
    : difference > 0 ? 'Up on last month' : difference < 0 ? 'Behind last month' : 'Level with last month'
  // The list is grouped by week, newest first; only the newest week shows until "Show all".
  const thisWeek = weekOf(today)[0]
  const byWeek = new Map<string, typeof rows>()
  for (const s of rows) {
    const monday = weekOf(visitDate(s.check_in))[0]
    byWeek.set(monday, [...(byWeek.get(monday) ?? []), s])
  }
  const weeks: [string, typeof rows][] = byWeek.size ? [...byWeek].slice(0, all ? undefined : 1) : [[thisWeek, []]]
  const loading = query.isPending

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
      <PageHead title="Attendance" actions={rows.length > 0 ? [{ label: 'Download visits as CSV', Icon: DownloadSimple, onClick: exportCsv }] : []} />
      {query.isError ? (
        <div role="alert" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
          <p className="text-lg font-bold">Couldn’t load your visits. Try again.</p>
          <button onClick={() => query.refetch()} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            {!yoga && (
              <section aria-label="Day streak" aria-busy={loading || undefined} className={`kit-tone-orange kit-card kit-enter flex min-h-72 flex-1 flex-col justify-between gap-4 rounded-[var(--radius-lg)] p-4 ${loading ? 'skeleton tile-loading' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className={`dot-num ${String(current).length > 2 ? 'text-[6rem]' : 'text-[8rem]'}`}>{current}</p>
                  <Fire size={String(current).length > 2 ? 96 : 128} weight={current > 0 ? 'fill' : 'regular'} className="shrink-0" aria-hidden="true" />
                </div>
                <div className="flex min-h-7 flex-wrap items-center gap-2">
                  <p className="text-xl font-black">day streak</p>
                  {remark && <span className={tagCls(difference! < 0 ? 'warn' : 'good')}>{remark}</span>}
                </div>
                <WeekDots days={week} loading={loading} />
              </section>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Block
                icon={CalendarCheck} label="Visits" loading={loading} figure={String(rows.length)} fit="000"
              />
              {yoga
                ? <Block icon={Clock} label="Total time" loading={loading} figure={span(totalMs)} />
                : <Block icon={Trophy} label="Best streak" loading={loading} figure={String(max)} unit={max === 1 ? 'day' : 'days'} fit="000" />}
            </div>
          </div>

          <ActivityCalendar month={month} onMonth={(m) => { setMonth(m); setAll(false) }} />

          <div className="lg:col-span-2">
            <Block
              size="wide" icon={Clock} loading={loading} className="[--fig-cap:4rem]"
              label={yoga ? 'Average visit' : 'Total time'}
              figure={span(yoga ? averageMs : totalMs)}
              note={yoga ? undefined : `Average ${span(averageMs)}`}
            />
          </div>

          {weeks.map(([monday, list]) => (
            <RowGroup
              key={monday}
              title={list.length === 0 ? 'Visits' : monday === thisWeek ? 'This week' : `Week of ${shortDate(`${monday}T00:00:00+05:30`)}`}
              count={list.length || undefined}
              loading={loading}
              empty="No visits this month."
              className="lg:col-span-2"
            >
              {list.map((s) => (
                <Row
                  key={s.check_in}
                  icon={SignIn}
                  title={visitDay(s.check_in)}
                  line={`${timeRange(s.check_in, s.check_out).replace('–', 'to')}${s.status === 'MANUALLY_CLOSED' ? ', auto-closed' : ''}`}
                  status={!s.check_out ? { label: 'Inside', tone: 'good' } : { label: formatDuration(s.check_in, s.check_out), tone: 'neutral' }}
                />
              ))}
            </RowGroup>
          ))}
          {!all && byWeek.size > 1 && <button type="button" onClick={() => setAll(true)} className={btn('secondary', 'lg', 'lg:col-span-2')}>Show all {rows.length} visits</button>}
        </div>
      )}
    </>
  )
}
