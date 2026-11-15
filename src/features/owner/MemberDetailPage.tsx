import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatDateTime, formatDuration } from '@/lib/format'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { useDirectory } from './api'
import { useMemberRecent, useMemberSessions } from './people-api'
import { addDays, DAY_NAMES, formatMinutes, istParts, istStart, mondayOf, todayIst } from './ist'
import { WeekCalendar } from './WeekCalendar'

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <p className="text-base font-extrabold">{label}</p>
      <p className="mt-auto pt-3 font-dot text-4xl leading-none lg:text-6xl">{value}</p>
      <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{note ?? ' '}</p>
    </div>
  )
}

/** One member: how often they come, which days, and every visit laid out by week. */
export default function MemberDetailPage() {
  const { id } = useParams()
  const directory = useDirectory()
  const person = id ? directory.data?.get(id) : undefined
  const thisWeek = mondayOf(todayIst())
  const [weekStart, setWeekStart] = useState(thisWeek)

  const week = useMemberSessions(id, istStart(weekStart), istStart(addDays(weekStart, 7)))
  const recent = useMemberRecent(id, 90)

  const summary = useMemo(() => {
    const perDow = [0, 0, 0, 0, 0, 0, 0]
    const dates = new Set<string>()
    for (const r of recent.data ?? []) {
      const p = istParts(r.check_in)
      perDow[p.dow] += 1
      dates.add(p.date)
    }
    return { perDow, days: dates.size, visits: recent.data?.length ?? 0 }
  }, [recent.data])
  const topDow = Math.max(...summary.perDow, 1)

  const weekMinutes = (week.data ?? []).reduce((s, v) => s + (v.check_out ? (new Date(v.check_out).getTime() - new Date(v.check_in).getTime()) / 60000 : 0), 0)

  return (
    <>
      <h1 className="text-4xl font-black">{person?.full_name ?? person?.email ?? 'Member'}</h1>
      {person?.full_name && <p className="mb-4 mt-1 text-sm text-muted-foreground">{person.email}</p>}
      {!person?.full_name && <div className="mb-4" />}

      {id && <MembershipPanel memberId={id} plansHref="/owner/plans/new" />}
      {id && <TrainerPanel memberId={id} />}
      {id && <div className="mt-4"><PaymentsPanel memberId={id} canVerify /></div>}

      <h2 className="mb-3 mt-8 text-xl font-bold">Visits</h2>
      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        {recent.isPending ? (
          <>
            <SkeletonCard className="tile rounded-[var(--radius-lg)]" />
            <SkeletonCard className="tile rounded-[var(--radius-lg)]" />
          </>
        ) : (
          <>
            <Figure label="Days visited" value={String(summary.days)} note="Last 90 days" />
            <Figure label="Visits" value={String(summary.visits)} note={summary.days > 0 ? `${(summary.visits / summary.days).toFixed(1)} per day visited` : undefined} />
          </>
        )}
        <Figure label="This week" value={String(week.data?.length ?? 0)} note={`${formatMinutes(weekMinutes)} trained`} />
      </div>

      <section className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5" aria-label="Which days they come">
        <h2 className="text-base font-extrabold">Which days they come</h2>
        <p className="mb-3 text-xs text-[var(--text-faint)]">Visits per weekday, last 90 days</p>
        <ul className="grid grid-cols-7 gap-1.5">
          {summary.perDow.map((n, i) => (
            <li key={DAY_NAMES[i]} className="flex flex-col items-center gap-1.5">
              <div className="flex h-20 w-full items-end rounded-md bg-secondary lg:h-28">
                <div className="w-full rounded-md bg-accent" style={{ height: `${(n / topDow) * 100}%` }} />
              </div>
              <span className="font-dot text-sm leading-none">{n}</span>
              <span className="text-xs text-muted-foreground">{DAY_NAMES[i]}</span>
            </li>
          ))}
        </ul>
      </section>

      <WeekCalendar
        weekStart={weekStart}
        visits={week.data ?? []}
        onPrev={() => setWeekStart((w) => addDays(w, -7))}
        onNext={() => setWeekStart((w) => addDays(w, 7))}
        canNext={weekStart < thisWeek}
      />

      <h2 className="mb-3 mt-6 text-xl font-bold">Visits this week</h2>
      <QueryList query={week} emptyTitle="No visits this week">
        {(rows) => (
          <ListCard>
            {rows.map((v) => (
              <ListRow key={v.id}>
                <RowHead
                  title={formatDateTime(v.check_in)}
                  aside={v.check_out ? <span className="font-dot text-2xl leading-none">{formatDuration(v.check_in, v.check_out)}</span> : <span className="rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">Inside now</span>}
                  sub={v.status === 'MANUALLY_CLOSED' ? 'Closed automatically after 12 hours' : undefined}
                />
              </ListRow>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
