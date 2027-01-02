import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Block, DotColumns } from '@/components/kit'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { useSwipeTabs } from '@/lib/useSwipeTabs'
import { Unavailable } from '@/components/shared/Unavailable'
import { UnderlineTabs } from '@/components/shared/UnderlineTabs'
import { PlanCard, PlanCardSkeleton } from '../staff/PlanCard'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { InvoicesPanel } from '../staff/InvoicesPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { useMemberPayments } from '../staff/staff-api'
import { MemberFacts, MemberFigures, MemberHeader, MemberHeaderSkeleton } from '../staff/MemberDetailsPanel'
import { HealthProfile } from '../health/HealthProfile'
import { classLabel, useMemberDirectory, type DirectoryRow } from '../staff/members-api'
import { MemberMenu } from './MemberMenu'
import { MemberAdminPanel, MemberGroupChips, useMemberAdmin } from './MemberAdmin'
import { useMemberRecent } from './people-api'
import { DAY_NAMES, istParts } from './ist'
import { EntryCalendar } from './WeekCalendar'

const TABS = [
  { id: 'profile', label: 'Plan' },
  { id: 'health', label: 'Health' },
  { id: 'money', label: 'Money' },
  { id: 'visits', label: 'Visits' },
] as const
type Tab = (typeof TABS)[number]['id']

/** One member, split into tabs (kept in the URL) so the phone page is one screen of one topic at a time:
 *  Plan (memberships, trainer, groups), Health (the health form), Money (bills, payments), Visits (how often, which days, the week). */
export default function MemberDetailPage({ desk = false }: { desk?: boolean }) {
  const { id } = useParams()
  return <MemberDetail key={id} id={id} desk={desk} />
}

/** The body of a member's page, also shown in the panel over a list (MemberPanel). The person first, then the tabs;
 *  it needs no second route, only the id. */
export function MemberDetail({ id, desk = false, onName }: { id: string | undefined; desk?: boolean; onName?: (name: string | null) => void }) {
  const { state } = useLocation()
  const directory = useMemberDirectory(!desk)
  // The row the list already holds draws the header at once, while the full directory loads.
  const listed = useQueryClient().getQueryData<DirectoryRow[]>(['staff', 'directory', false])
  const person = id ? (directory.data ?? listed)?.find((m) => m.user_id === id) : undefined
  const name = person?.full_name ?? null
  useEffect(() => onName?.(name), [name, onName])
  const [vview, setVview] = useState<'chart' | 'days' | 'list'>('chart')
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'profile'
  const sections = useRef<HTMLDivElement>(null)
  const setTab = (t: Tab) => {
    setParams((p) => { p.set('tab', t); return p }, { replace: true, state })
    // Scrolled down in one section, the next one opens from its top.
    if ((sections.current?.getBoundingClientRect().top ?? 0) < 0) sections.current?.scrollIntoView({ block: 'start' })
  }
  const swipe = useSwipeTabs(TABS.map((t) => t.id), tab, setTab)
  const [money, setMoney] = useState<'payments' | 'bills'>('payments')

  const recent = useMemberRecent(id, 90)

  // Refunds waiting for the owner show as a number on the Money tab.
  const payments = useMemberPayments(id ?? '').data
  const refunds = desk ? 0 : (payments ?? []).reduce((n, p) => n + p.refunds.filter((r) => r.status === 'PENDING').length, 0)

  const perDow = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0]
    for (const r of recent.data ?? []) counts[istParts(r.check_in).dow] += 1
    return counts
  }, [recent.data])
  const admin = useMemberAdmin(person ?? ({ user_id: '', member_class: 'ACTIVE', group_ids: [], full_name: null } as unknown as NonNullable<typeof person>))

  const canSell = !!person && person.member_class !== 'DELETED' && person.member_class !== 'BLOCKED'

  return (
    <div className="@container">
      {person && !desk && <MemberAdminPanel a={admin} />}
      {!person && (
        <div className="mb-4">
          {!directory.isPending && <h1 className="mb-4 text-3xl font-black lg:text-4xl">Member</h1>}
          {directory.isPending ? <MemberHeaderSkeleton />
            : directory.isLoadingError ? <Unavailable error={directory.error} onRetry={() => void directory.refetch()} />
            : <p className="text-base text-muted-foreground">No member found.</p>}
        </div>
      )}
      {person && <MemberHeader member={person} menu={<MemberMenu memberId={person.user_id} name={person.full_name} admin={desk ? undefined : admin} />} />}

      <div ref={sections} className="mt-4">
        <div className="sticky top-[var(--title-h,0px)] z-10 -mx-4 mb-4 bg-background px-4 py-2 lg:static lg:mx-0 lg:px-0">
          <UnderlineTabs label="Member sections" tabs={TABS.map((t) => (t.id === 'money' ? { ...t, count: refunds } : t))} value={tab} onChange={setTab} />
        </div>

        <div {...swipe}>
      {/* Phone order: plan, tiles, trainer, groups, memberships, details. Details stay last: they arrive late, and there they push nothing. */}
      {tab === 'profile' && (
        <div className="grid gap-4 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] @3xl:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            {person && <PlanCard memberId={person.user_id} canSell={canSell} shown={classLabel(person)} />}
            {/* Their places are held while the person loads, so what is below does not jump down. */}
            {!person && directory.isPending && <><PlanCardSkeleton /><div className="grid grid-cols-2 gap-2"><Block label="Visits, 90 days" loading /><Block label="Yoga left" loading /></div></>}
            {person && <MemberFigures member={person} visits90={recent.data ? recent.data.length : null} onVisits={() => setTab('visits')} />}
            {id && <TrainerPanel memberId={id} />}
            {person && <MemberGroupChips member={person} />}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            {id && <MembershipPanel memberId={id} canSell={canSell} />}
            {person && <div className="empty:hidden"><MemberFacts member={person} /></div>}
          </div>
        </div>
      )}

      {tab === 'health' && id && (
        <div className="@max-2xl:[&_[class*=columns-2]]:!columns-1">
          <HealthProfile memberId={id} self={false} canEditTests={!desk} />
        </div>
      )}

      {tab === 'money' && id && (
        <>
          {/* Narrow: Payments (what was paid) first, Bills (a long list) one tap away. Wide shows both side by side. */}
          <div className="mb-4 @3xl:hidden">
            <FilterTabs label="Money views" value={money} onChange={setMoney} tabs={[{ id: 'payments', label: 'Payments', waiting: refunds }, { id: 'bills', label: 'Bills' }]} />
          </div>
          <div className="grid gap-4 @3xl:grid-cols-2 @3xl:items-start [&>*]:min-w-0">
            <div className={money === 'bills' ? '' : '@max-3xl:hidden'}><InvoicesPanel memberId={id} owner={!desk} printBase={desk ? '/reception/invoices' : '/owner/invoices'} /></div>
            <div className={money === 'payments' ? '' : '@max-3xl:hidden'}><PaymentsPanel memberId={id} canVerify={!desk} /></div>
          </div>
        </>
      )}

      {tab === 'visits' && (
        <>
          <div className="mb-4">
            <FilterTabs label="Visit views" value={vview} onChange={setVview} tabs={[{ id: 'chart', label: 'Calendar' }, { id: 'days', label: 'Busy days' }, { id: 'list', label: 'All visits' }]} />
          </div>
          {vview === 'days' ? (
            <section className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4" aria-label="Which days they come">
              <h2 className="mb-4 text-lg font-extrabold">Visit days</h2>
              <DotColumns caption="Visits by weekday, last 90 days" data={perDow.map((n, i) => ({ label: DAY_NAMES[i], value: n }))} />
            </section>
          ) : (
            id && <EntryCalendar memberId={id} mode={vview} />
          )}
        </>
      )}
        </div>
      </div>
    </div>
  )
}
