import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { DotUnits } from '@/components/shared/Figure'
import { CompactRow, ListCard, RowTag, StatStrip } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDuration } from '@/lib/format'
import { shortDate, shortTime } from '@/lib/short'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { InvoicesPanel } from '../staff/InvoicesPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { ContactButtons } from '../staff/comms/ContactButtons'
import { MemberDetailsPanel } from '../staff/MemberDetailsPanel'
import { classLabel, useMemberDirectory } from '../staff/members-api'
import { MemberAdminMenu, MemberAdminPanel, MemberGroupChips, useMemberAdmin } from './MemberAdmin'
import { useMemberRecent, useMemberSessions } from './people-api'
import { addDays, DAY_NAMES, formatMinutes, istParts, istStart, mondayOf, todayIst } from './ist'
import { WeekCalendar } from './WeekCalendar'

/** One member: how often they come, which days, and every visit laid out by week. */
export default function MemberDetailPage() {
  const { id } = useParams()
  const directory = useMemberDirectory(true)
  const person = id ? directory.data?.find((m) => m.user_id === id) : undefined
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

  const admin = useMemberAdmin(person ?? ({ user_id: '', member_class: 'ACTIVE', group_ids: [], full_name: null } as unknown as NonNullable<typeof person>))
  const weekMinutes = (week.data ?? []).reduce((s, v) => s + (v.check_out ? (new Date(v.check_out).getTime() - new Date(v.check_in).getTime()) / 60000 : 0), 0)

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className="min-w-0 break-words text-4xl font-black">{person?.full_name ?? person?.email ?? 'Member'}</h1>
        {person && <MemberAdminMenu a={admin} />}
      </div>
      <p className="mb-4 mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {person && <RowTag>{classLabel(person)}</RowTag>}
        {person?.full_name && person.email}
      </p>

      {person && (
        <>
          <div className="mb-4"><ContactButtons phone={person.phone} /></div>
          <MemberDetailsPanel memberId={person.user_id} details={{ fullName: person.full_name, phone: person.phone, dob: person.date_of_birth, avatarPath: person.avatar_path }} />
          <MemberGroupChips member={person} />
          <MemberAdminPanel a={admin} />
        </>
      )}

      {id && <MembershipPanel memberId={id} plansHref="/owner/plans/new" />}
      {id && <TrainerPanel memberId={id} />}
      {id && <InvoicesPanel memberId={id} owner printBase="/owner/invoices" />}
      {id && <div className="mt-4"><PaymentsPanel memberId={id} canVerify /></div>}

      <h2 className="mb-3 mt-8 text-lg font-extrabold">Visits</h2>
      <StatStrip items={[
        { label: 'Days visited · 90 days', value: recent.isPending ? '–' : summary.days },
        { label: 'Visits · 90 days', value: recent.isPending ? '–' : summary.visits },
        { label: 'This week', value: week.data?.length ?? 0 },
        { label: 'Trained this week', value: formatMinutes(weekMinutes) },
      ]} />

      <section className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5" aria-label="Which days they come">
        <h2 className="text-lg font-extrabold">Which days they come</h2>
        <p className="mb-3 text-xs text-[var(--text-faint)]">Visits per weekday, last 90 days</p>
        <ul className="grid grid-cols-7 gap-2">
          {summary.perDow.map((n, i) => (
            <li key={DAY_NAMES[i]} className="flex flex-col items-center gap-2">
              <div className="flex h-20 w-full items-end rounded-md bg-secondary lg:h-28">
                <div className="w-full rounded-md bg-accent" style={{ height: `${(n / topDow) * 100}%` }} />
              </div>
              <span className="text-sm font-medium tabular-nums leading-none">{n}</span>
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

      <h2 className="mb-3 mt-8 text-lg font-extrabold">Visits this week</h2>
      <QueryList query={week} emptyTitle="No visits this week">
        {(rows) => (
          <ListCard>
            {rows.map((v) => (
              <CompactRow
                key={v.id}
                title={`${new Date(v.check_in).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' })} ${shortDate(v.check_in)}`}
                tag={!v.check_out ? <RowTag tone="good">Inside now</RowTag> : v.status === 'MANUALLY_CLOSED' ? <RowTag tone="warn">Auto-closed</RowTag> : undefined}
                meta={v.check_out ? `${shortTime(v.check_in)} to ${shortTime(v.check_out)}` : `In at ${shortTime(v.check_in)}`}
                value={v.check_out ? <span className="dot-num whitespace-nowrap text-lg"><DotUnits text={formatDuration(v.check_in, v.check_out)} /></span> : undefined}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
