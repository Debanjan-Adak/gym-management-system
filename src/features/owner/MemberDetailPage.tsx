import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { DotUnits } from '@/components/shared/Figure'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { CompactRow, ListCard, RowTag, StatStrip } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDuration } from '@/lib/format'
import { shortDate, shortTime } from '@/lib/short'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { InvoicesPanel } from '../staff/InvoicesPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { MemberHeader } from '../staff/MemberDetailsPanel'
import { HealthProfile } from '../health/HealthProfile'
import { ProfileFacts } from '../staff/ProfileFacts'
import { useMemberDirectory } from '../staff/members-api'
import { MemberAdminMenu, MemberAdminPanel, MemberGroupChips, useMemberAdmin } from './MemberAdmin'
import { useMemberRecent, useMemberSessions } from './people-api'
import { addDays, DAY_NAMES, formatMinutes, istParts, istStart, mondayOf, todayIst } from './ist'
import { WeekCalendar } from './WeekCalendar'

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'health', label: 'Health' },
  { id: 'money', label: 'Money' },
  { id: 'visits', label: 'Visits' },
] as const
type Tab = (typeof TABS)[number]['id']

/** One member, split into tabs (kept in the URL) so the phone page is one screen of one topic at a time:
 *  Profile (details, groups, plan, trainer), Health (the health form), Money (bills, payments), Visits (how often, which days, the week). */
export default function MemberDetailPage() {
  const { id } = useParams()
  const directory = useMemberDirectory(true)
  const person = id ? directory.data?.find((m) => m.user_id === id) : undefined
  const thisWeek = mondayOf(todayIst())
  const [weekStart, setWeekStart] = useState(thisWeek)
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'profile'
  const setTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p }, { replace: true })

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
      {person ? <MemberHeader member={person} menu={<MemberAdminMenu a={admin} />} /> : <h1 className="mb-4 text-3xl font-black lg:text-4xl">Member</h1>}
      {person && <MemberAdminPanel a={admin} />}
      {person && <ProfileFacts member={person} onOpen={setTab} />}

      <div className="sticky top-0 z-10 -mx-4 mb-4 bg-background px-4 py-2 lg:static lg:mx-0 lg:px-0">
        <FilterTabs label="Member sections" tabs={[...TABS]} value={tab} onChange={setTab} />
      </div>

      {tab === 'profile' && (
        <>
          {person && <MemberGroupChips member={person} />}
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
            <div>{id && <MembershipPanel memberId={id} plansHref="/owner/plans/new" />}</div>
            <div>{id && <TrainerPanel memberId={id} />}</div>
          </div>
        </>
      )}

      {tab === 'health' && id && <HealthProfile memberId={id} self={false} canEditTests />}

      {tab === 'money' && id && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
          <div><InvoicesPanel memberId={id} owner printBase="/owner/invoices" /></div>
          <div><PaymentsPanel memberId={id} canVerify /></div>
        </div>
      )}

      {tab === 'visits' && (
        <>
          <p className="mb-2 text-sm text-muted-foreground">Days visited and visits count the last 90 days.</p>
          <StatStrip items={[
            { label: 'Days visited', value: summary.days, loading: recent.isPending },
            { label: 'Visits', value: summary.visits, loading: recent.isPending },
            { label: 'This week', value: week.data?.length ?? 0, loading: week.isPending },
            { label: 'Trained this week', value: formatMinutes(weekMinutes), loading: week.isPending },
          ]} />

          <section className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5" aria-label="Which days they come">
            <h2 className="text-lg font-extrabold">Which days they come</h2>
            <p className="mb-3 text-xs text-[var(--text-faint)]">Visits per weekday, last 90 days</p>
            <ul className="grid grid-cols-7 gap-2">
              {summary.perDow.map((n, i) => (
                <li key={DAY_NAMES[i]} className="flex flex-col items-center gap-2">
                  <div className="flex h-14 w-full items-end rounded-md bg-secondary lg:h-28">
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

          <div className="mt-2">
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
          </div>
        </>
      )}
    </>
  )
}
