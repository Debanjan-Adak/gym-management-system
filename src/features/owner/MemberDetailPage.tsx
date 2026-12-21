import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { useSwipeTabs } from '@/lib/useSwipeTabs'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { UnderlineTabs } from '@/components/shared/UnderlineTabs'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { InvoicesPanel } from '../staff/InvoicesPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { TempPassword } from '../staff/TempPassword'
import { MemberHeader } from '../staff/MemberDetailsPanel'
import { HealthProfile } from '../health/HealthProfile'
import { useMemberDirectory } from '../staff/members-api'
import { MemberAdminMenu, MemberAdminPanel, MemberGroupChips, useMemberAdmin } from './MemberAdmin'
import { useMemberRecent, useMemberSessions } from './people-api'
import { addDays, DAY_NAMES, formatMinutes, istParts, istStart, mondayOf, todayIst } from './ist'
import { EntryCalendar } from './WeekCalendar'

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'health', label: 'Health' },
  { id: 'money', label: 'Money' },
  { id: 'visits', label: 'Visits' },
] as const
type Tab = (typeof TABS)[number]['id']

/** One member, split into tabs (kept in the URL) so the phone page is one screen of one topic at a time:
 *  Profile (details, groups, plan, trainer), Health (the health form), Money (bills, payments), Visits (how often, which days, the week). */
export default function MemberDetailPage({ desk = false }: { desk?: boolean }) {
  const { id } = useParams()
  const directory = useMemberDirectory(!desk)
  const person = id ? directory.data?.find((m) => m.user_id === id) : undefined
  const thisWeek = mondayOf(todayIst())
  const [vview, setVview] = useState<'chart' | 'days' | 'list'>('chart')
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'profile'
  const setTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p }, { replace: true })
  const swipe = useSwipeTabs(TABS.map((t) => t.id), tab, setTab)
  const [money, setMoney] = useState<'payments' | 'bills'>('payments')

  const week = useMemberSessions(id, istStart(thisWeek), istStart(addDays(thisWeek, 7)))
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
    <div {...swipe}>
      {person ? <MemberHeader member={person} menu={desk ? undefined : <MemberAdminMenu a={admin} />} /> : (
        <div className="mb-6">
          <h1 className="mb-4 text-3xl font-black lg:text-4xl">Member</h1>
          {!desk && directory.isPending ? <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" label="Loading member" /> : directory.isError ? <p role="alert" className="text-base text-[var(--danger)]">Couldn’t load this member. Try again in a moment.</p> : null}
        </div>
      )}
      {person && !desk && <MemberAdminPanel a={admin} />}

      <div className="sticky top-0 z-10 -mx-4 mb-4 bg-background px-4 py-2 lg:static lg:mx-0 lg:px-0">
        <UnderlineTabs label="Member sections" tabs={[...TABS]} value={tab} onChange={setTab} />
      </div>

      {tab === 'profile' && (
        <>
          {person && <MemberGroupChips member={person} />}
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
            <div className="flex flex-col gap-4">
              {id && <MembershipPanel memberId={id} owner={!desk} />}
              {id && <TrainerPanel memberId={id} />}
              {id && <TempPassword userId={id} name={person?.full_name} />}
            </div>
            <div>{id && <PaymentsPanel memberId={id} canVerify={!desk} />}</div>
          </div>
        </>
      )}

      {tab === 'health' && id && <HealthProfile memberId={id} self={false} canEditTests={!desk} />}

      {tab === 'money' && id && (
        <>
          {/* Phones: Payments (what was paid) first, Bills (a long list) one tap away. PC shows both side by side. */}
          <div className="mb-3 lg:hidden">
            <FilterTabs label="Money views" value={money} onChange={setMoney} tabs={[{ id: 'payments', label: 'Payments' }, { id: 'bills', label: 'Bills' }]} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
            <div className={money === 'bills' ? '' : 'max-lg:hidden'}><InvoicesPanel memberId={id} owner={!desk} printBase={desk ? '/reception/invoices' : '/owner/invoices'} /></div>
            <div className={money === 'payments' ? '' : 'max-lg:hidden'}><PaymentsPanel memberId={id} canVerify={!desk} /></div>
          </div>
        </>
      )}

      {tab === 'visits' && (
        <>
          <div className="mb-3">
            <FilterTabs label="Visit views" value={vview} onChange={setVview} tabs={[{ id: 'chart', label: 'Entry chart' }, { id: 'days', label: 'Busy days' }, { id: 'list', label: 'All visits' }]} />
          </div>
          <p className="mb-3 text-sm text-muted-foreground">
            <b className="text-foreground">{summary.days}</b> days and <b className="text-foreground">{summary.visits}</b> visits in 90 days · <b className="text-foreground">{week.data?.length ?? 0}</b> this week · <b className="text-foreground">{formatMinutes(weekMinutes)}</b> trained this week
          </p>

          <div>
            {vview === 'days' ? (
          <section className="rounded-[var(--radius-lg)] border bg-card p-4" aria-label="Which days they come">
            <h2 className="mb-3 text-lg font-extrabold">Which days they come, last 90 days</h2>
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

            ) : (
              <EntryCalendar memberId={id} mode={vview} />
            )}
          </div>
        </>
      )}
    </div>
  )
}
