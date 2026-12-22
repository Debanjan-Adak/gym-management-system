import { useMemo, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { DotColumns } from '@/components/kit'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { useSwipeTabs } from '@/lib/useSwipeTabs'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { UnderlineTabs } from '@/components/shared/UnderlineTabs'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { InvoicesPanel } from '../staff/InvoicesPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { TempPassword } from '../staff/TempPassword'
import { MemberFacts, MemberFigures, MemberHeader } from '../staff/MemberDetailsPanel'
import { HealthProfile } from '../health/HealthProfile'
import { useMemberDirectory, type DirectoryRow } from '../staff/members-api'
import { MemberMenu } from './MemberMenu'
import { MemberAdminPanel, MemberGroupChips, useMemberAdmin } from './MemberAdmin'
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
  return <MemberDetail key={id} id={id} desk={desk} />
}

/** The body of a member's page, also shown in the panel over a list (MemberPanel). On PC: tiles and tabs on the left,
 *  the profile column on the right; it needs no second route, only the id. */
export function MemberDetail({ id, desk = false }: { id: string | undefined; desk?: boolean }) {
  const { state } = useLocation()
  const directory = useMemberDirectory(!desk)
  // The row the list already holds draws the header at once, while the full directory loads.
  const listed = useQueryClient().getQueryData<DirectoryRow[]>(['staff', 'directory', false])
  const person = id ? (directory.data ?? listed)?.find((m) => m.user_id === id) : undefined
  const thisWeek = mondayOf(todayIst())
  const [vview, setVview] = useState<'chart' | 'days' | 'list'>('chart')
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'profile'
  const setTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p }, { replace: true, state })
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
  const admin = useMemberAdmin(person ?? ({ user_id: '', member_class: 'ACTIVE', group_ids: [], full_name: null } as unknown as NonNullable<typeof person>))
  const weekMinutes = (week.data ?? []).reduce((s, v) => s + (v.check_out ? (new Date(v.check_out).getTime() - new Date(v.check_in).getTime()) / 60000 : 0), 0)

  return (
    <div {...swipe}>
      {person && !desk && <MemberAdminPanel a={admin} />}
      {!person && (
        <div className="mb-6">
          {!directory.isPending && <h1 className="mb-4 text-3xl font-black lg:text-4xl">Member</h1>}
          {directory.isPending ? <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" label="Loading member" />
            : directory.isError ? <p role="alert" className="text-base text-[var(--danger)]">Couldn’t load this member. Try again in a moment.</p>
            : <p className="text-base text-muted-foreground">No member found.</p>}
        </div>
      )}

      {/* Narrow: person, figures, tabs. Wide (page or panel): the person is a fixed column on the right. */}
      <div className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:items-start">
        {person && (
          <aside aria-label="Profile" className="flex min-w-0 flex-col gap-4 @4xl:col-start-2 @4xl:row-start-1">
            <MemberHeader member={person} menu={<MemberMenu memberId={person.user_id} admin={desk ? undefined : admin} />} />
            <div className="hidden @4xl:block"><MemberFacts member={person} /></div>
          </aside>
        )}
        <div className="min-w-0 @4xl:col-start-1 @4xl:row-start-1">
          {person && (
            <div className="mb-4 flex flex-col gap-2">
              <MemberFigures
                member={person}
                visits90={recent.data ? summary.visits : null}
                week={week.data ? { visits: week.data.length, time: formatMinutes(weekMinutes) } : null}
              />
              <div className="@4xl:hidden"><MemberFacts member={person} /></div>
            </div>
          )}
        <div className="@container">
      <div className="sticky top-0 z-10 -mx-4 mb-4 bg-background px-4 py-2 lg:static lg:mx-0 lg:px-0">
        <UnderlineTabs label="Member sections" tabs={[...TABS]} value={tab} onChange={setTab} />
      </div>

      {tab === 'profile' && (
        <>
          <div className="grid gap-4 @2xl:grid-cols-2 @2xl:items-start [&>*]:min-w-0">
            <div className="flex flex-col gap-4">
              {id && <MembershipPanel memberId={id} owner={!desk} />}
              {id && <TrainerPanel memberId={id} />}
              {id && <TempPassword userId={id} name={person?.full_name} />}
            </div>
            <div className="flex flex-col gap-4">
              {person && <MemberGroupChips member={person} />}
              {id && <PaymentsPanel memberId={id} canVerify={!desk} />}
            </div>
          </div>
        </>
      )}

      {tab === 'health' && id && (
        <div className="@max-2xl:[&_[class*=columns-2]]:!columns-1">
          <HealthProfile memberId={id} self={false} canEditTests={!desk} />
        </div>
      )}

      {tab === 'money' && id && (
        <>
          {/* Narrow: Payments (what was paid) first, Bills (a long list) one tap away. Wide shows both side by side. */}
          <div className="mb-3 @3xl:hidden">
            <FilterTabs label="Money views" value={money} onChange={setMoney} tabs={[{ id: 'payments', label: 'Payments' }, { id: 'bills', label: 'Bills' }]} />
          </div>
          <div className="grid gap-4 @3xl:grid-cols-2 @3xl:items-start [&>*]:min-w-0">
            <div className={money === 'bills' ? '' : '@max-3xl:hidden'}><InvoicesPanel memberId={id} owner={!desk} printBase={desk ? '/reception/invoices' : '/owner/invoices'} /></div>
            <div className={money === 'payments' ? '' : '@max-3xl:hidden'}><PaymentsPanel memberId={id} canVerify={!desk} /></div>
          </div>
        </>
      )}

      {tab === 'visits' && (
        <>
          <div className="mb-3">
            <FilterTabs label="Visit views" value={vview} onChange={setVview} tabs={[{ id: 'chart', label: 'Entry chart' }, { id: 'days', label: 'Busy days' }, { id: 'list', label: 'All visits' }]} />
          </div>
          <p className="mb-3 text-base text-muted-foreground">
            90 days: <b className="text-foreground">{summary.days}</b> days, <b className="text-foreground">{summary.visits}</b> visits
          </p>

          <div>
            {vview === 'days' ? (
          <section className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4" aria-label="Which days they come">
            <h2 className="mb-3 text-lg font-extrabold">Visit days</h2>
            <DotColumns caption="Visits by weekday, last 90 days" data={summary.perDow.map((n, i) => ({ label: DAY_NAMES[i], value: n }))} />
          </section>

            ) : (
              <EntryCalendar memberId={id} mode={vview} />
            )}
          </div>
        </>
      )}
        </div>
        </div>
      </div>
      </div>
    </div>
  )
}
