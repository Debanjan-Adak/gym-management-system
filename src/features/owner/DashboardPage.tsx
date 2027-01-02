import { Cake, ChartLineUp, ChatCircleText, ClipboardText, Fingerprint, IdentificationCard, Money, UserPlus, Wallet, WhatsappLogo } from '@phosphor-icons/react'
import { MarkrTile } from './MarkrAnalysis'
import { useEffect, useLayoutEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { Block, PageHead, PillBars, Row } from '@/components/kit'
import { Trend } from '@/components/shared/Trend'
import { Avatar } from '@/components/shared/ListCard'
import { Dropdown } from '@/components/shared/Dropdown'
import { QuickTile, QuickTiles } from '@/components/shared/QuickTile'
import { Sheet } from '@/components/shared/Sheet'
import { TONE } from '@/components/shared/StatTile'
import { Block as Skel } from '@/components/shared/Skeleton'
import { useGymProfile } from '@/features/public/api'
import { formatINR } from '@/lib/format'
import { useDues } from '../staff/billing-api'
import { atRegistrations, useWaiting } from '../staff/useWaiting'
import { waHref } from '@/lib/contact'
import { todayIst } from './ist'
import { useWide } from '@/lib/useWide'
import { birthdayText } from '../staff/comms/wa-text'
import { SlidePager } from '@/components/shared/SlidePager'
import { SlideButton } from '../member/SlideButton'
import { calm } from '@/lib/motion'
import { useAllComplaints, useMovement, useOverview, useRevenueSeries, type Grain } from './api'
import { useBirthdaysToday, useToday } from './dashboard-api'
import { ArrivalsTile } from './ArrivalsTile'
import { AddPersonSheet } from './AddPerson'
import { PlansEnding } from './PlansEnding'

const dash = '–'

const LABEL: Record<Grain, (d: Date) => string> = {
  day: (d) => String(d.getUTCDate()),
  week: (d) => String(d.getUTCDate()),
  month: (d) => d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }),
  year: (d) => `'${String(d.getUTCFullYear()).slice(2)}`,
}
const PERIODS = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
] as const
const BEFORE: Record<Grain, string> = { day: 'yesterday', week: 'last week', month: 'last month', year: 'last year' }

/** The money slab: revenue after repair costs for the current day / week / month / year, with the last six as bars. */
function RevenueHero() {
  const [grain, setGrain] = useState<Grain>('month')
  const { data, isPending, isLoadingError: isError } = useRevenueSeries(grain, 6)
  const row = data?.[data.length - 1]
  const prev = data && data.length > 1 ? data[data.length - 2] : undefined
  const netOf = (r: { revenue: number | string; repair_cost: number | string }) => Number(r.revenue) - Number(r.repair_cost)
  const change = row && prev && netOf(prev) !== 0 ? Math.round(((netOf(row) - netOf(prev)) / Math.abs(netOf(prev))) * 100) : null
  const value = isPending || isError || !row ? dash : formatINR(netOf(row))
  return (
    <Block
      tone="money" size="tall" icon={ChartLineUp} label="Net revenue" to="/owner/payments" loading={isPending} figure={value} className="max-lg:!min-h-0"
      note={isError ? 'Couldn’t load' : change === null ? undefined : <Trend direction={change > 0 ? 'up' : change < 0 ? 'down' : 'level'} value={`${Math.abs(change)}%`}
        label={change === 0 ? `Level with ${BEFORE[grain]}` : `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)}% on ${BEFORE[grain]}`} />}
      picker={<Dropdown label="Revenue period" value={grain} options={[...PERIODS]} onChange={setGrain} align="right" />}
      visual={data && data.length > 1 && <PillBars caption="Net revenue by period" format={formatINR} data={data.map((r) => ({ label: LABEL[grain](new Date(`${String(r.bucket).slice(0, 10)}T00:00:00Z`)), value: netOf(r) }))} />}
    />
  )
}

const OPEN = ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS']
const firstName = (n: string | null | undefined) => n?.trim().split(/\s+/)[0] || 'Member'

/** The top card: net revenue, then a page for today's birthdays and one for complaints, each only when there is one. */
function TopCard() {
  const born = useBirthdaysToday().data ?? []
  const complaints = (useAllComplaints().data ?? []).filter((c) => OPEN.includes(c.status))
  const [wishing, setWishing] = useState(false)
  const words = 'line-clamp-3 break-words pb-1 text-xl font-extrabold leading-7 lg:text-3xl lg:leading-[1.25]'
  const pages = [{ key: 'revenue', node: <RevenueHero /> }]
  if (complaints.length) pages.push({ key: 'complaints', node: (
    <Block tone="yellow" size="tall" icon={ChatCircleText} label={complaints.length === 1 ? 'Complaint' : `${complaints.length} complaints`} className="max-lg:!min-h-0"
      to={complaints.length === 1 ? `/owner/complaints/${complaints[0].id}` : '/owner/complaints'}
      visual={<div className="flex flex-col gap-4"><p className={words}>{complaints[0].title}</p><SlideButton>{complaints.length === 1 ? 'Answer it' : 'See all'}</SlideButton></div>} />
  ) })
  if (born.length) pages.push({ key: 'birthdays', node: (
    <Block tone="pink" size="tall" icon={Cake} label={born.length === 1 ? 'Birthday today' : 'Birthdays today'} className="max-lg:!min-h-0" onOpen={() => setWishing(true)}
      visual={<div className="flex flex-col gap-4"><p className={words}>{born.length > 2 ? `${firstName(born[0].full_name)} and ${born.length - 1} more` : born.map((b) => firstName(b.full_name)).join(' and ')}</p><SlideButton>Send a wish</SlideButton></div>} />
  ) })
  return (
    <div className="col-span-2 min-w-0 lg:order-last">
      <SlidePager label="Highlights" auto={pages.length > 1 && !calm()} dots="below" pages={pages} />
      <BirthdaySheet open={wishing} onClose={() => setWishing(false)} />
    </div>
  )
}

/** The four numbers the owner checks each day, one colour each: money in today, money still owed, who is inside, members. */
function SmallFigures() {
  const overview = useOverview()
  const today = useToday()
  const dues = useDues(null)
  const t = today.data
  const o = overview.data
  const collected = t ? formatINR(t.collected) : dash
  const owed = dues.data ? formatINR(dues.data.reduce((sum, d) => sum + Number(d.balance), 0)) : dash
  const inside = o?.occupancy == null ? dash : String(o.occupancy)
  const active = o?.activeSubs == null ? dash : String(o.activeSubs)
  // A PC has room for one more fact under each number.
  const wide = useWide()
  const day = todayIst()
  const owing = new Set(dues.data?.map((d) => d.member_user_id)).size
  const late = new Set(dues.data?.filter((d) => d.due_on < day).map((d) => d.member_user_id)).size
  const fit = [collected, owed].reduce((a, b) => (b.length > a.length ? b : a))
  return (
    <>
      <Block tone="money" icon={Money} label="Paid today" to="/owner/payments" loading={today.isPending} figure={collected} fit={fit} note={today.isLoadingError ? 'Couldn’t load' : wide && !t ? '\u00a0' : wide && t ? (t.payments ? `${t.payments} ${t.payments === 1 ? 'payment' : 'payments'}` : 'No payments yet') : undefined} />
      <Block tone="yellow" label="To collect" to="/owner/dues" loading={dues.isPending} figure={owed} fit={fit} note={dues.isLoadingError ? 'Couldn’t load' : wide && !dues.data ? '\u00a0' : wide && dues.data ? (owing ? `${owing} ${owing === 1 ? 'member' : 'members'}${late ? `, ${late} late` : ''}` : 'Nobody owes') : undefined} />
      <Block tone="lilac" icon={Fingerprint} label="Inside now" to="/owner/attendance" loading={overview.isPending} figure={inside} unit={o?.capacity ? `/ ${o.capacity}` : undefined}
        note={wide ? (t ? `${t.visits} ${t.visits === 1 ? 'visit' : 'visits'} today` : today.isPending ? '\u00a0' : undefined) : undefined} />
      <Block tone="pink" icon={IdentificationCard} label="Members" to="/owner/members" loading={overview.isPending} figure={active}
        note={wide ? (o?.expiring != null ? (o.expiring ? `${o.expiring} ${o.expiring === 1 ? 'plan ends' : 'plans end'} this week` : 'No plan ends this week') : overview.isPending ? '\u00a0' : undefined) : undefined} />
    </>
  )
}

/** Arrivals by hour and who joined this month. A PC adds the open complaints and today's birthdays; on a phone those are pages of
 *  the top card. With no complaint open, the new members take the whole place on a PC with their months. */
function SlowerFigures() {
  const { data, isPending, isLoadingError: isError } = useMovement('month', 6)
  const open = useWaiting()?.complaints ?? 0
  const now = data?.[data.length - 1]
  const wide = useWide()
  const big = wide && !open
  return (
    <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <ArrivalsTile className="col-span-2 lg:row-span-2" />
      <Block
        tone="brown" size={big || !wide ? 'wide' : undefined} icon={UserPlus} label="Joined this month" to="/owner/reports?report=movement" loading={isPending} className={big ? 'col-span-2' : 'max-lg:col-span-2'}
        figure={now ? String(now.new_members) : dash}
        note={isError ? 'Couldn’t load' : now?.churned ? `${now.churned} did not renew` : undefined}
        visual={big && data && data.length > 1 && <PillBars caption="New members by month" data={data.map((m) => ({ label: LABEL.month(new Date(`${m.bucket}T00:00:00Z`)), value: m.new_members }))} />}
      />
      {wide && open > 0 && <Block tone="yellow" icon={ChatCircleText} label="Complaints to answer" to="/owner/complaints" figure={String(open)} />}
      {wide && <BirthdayTile />}
    </div>
  )
}

/** Whose birthday is today (PC). */
function BirthdayTile() {
  const birthdays = useBirthdaysToday()
  const [open, setOpen] = useState(false)
  const born = birthdays.data ?? []
  const first = firstName(born[0]?.full_name)
  return (
    <>
      <Block tone="pink" size="wide" icon={Cake} label="Birthdays today" className="!col-span-2" loading={birthdays.isPending}
        figure={birthdays.data ? String(born.length) : dash}
        note={birthdays.isPending ? '\u00a0' : birthdays.isLoadingError ? 'Couldn’t load' : born.length === 0 ? 'Nobody today' : born.length === 1 ? first : `${first} +${born.length - 1}`}
        onOpen={born.length ? () => setOpen(true) : undefined} />
      <BirthdaySheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Today's names, each with a wish ready to send on WhatsApp. */
function BirthdaySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const born = useBirthdaysToday().data ?? []
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  return (
      <Sheet open={open} onClose={onClose} title="Birthdays today">
        <ul className="grid grid-cols-1 gap-2">
          {born.map((b) => {
            const wa = waHref(b.phone, birthdayText(b.full_name, gym))
            return (
              <Row key={b.user_id} to={`/owner/members/${b.user_id}`} avatar={<Avatar name={b.full_name} />} title={b.full_name ?? 'Member'}
                line={[b.turns > 0 ? `Turns ${b.turns}` : null, wa ? null : 'No phone number'].filter(Boolean).join(' · ')}
                menu={wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Send ${b.full_name ?? 'this member'} a birthday wish on WhatsApp`} className="kit-press grid size-12 shrink-0 place-items-center">
                    <WhatsappLogo size={28} weight="fill" aria-hidden="true" />
                  </a>
                ) : undefined} />
            )
          })}
        </ul>
      </Sheet>
  )
}

/** The jobs the owner opens most. What waits for a yes shows as a count on its own button. */
function QuickTools() {
  const waiting = useWaiting()
  const [adding, setAdding] = useState(false)
  return (
    <>
    {adding && <AddPersonSheet onClose={() => setAdding(false)} />}
    <QuickTiles label="Quick tools">
      <QuickTile onClick={() => setAdding(true)} label="Add person" icon={UserPlus} tone={TONE.refOrange} />
      <QuickTile to="/owner/attendance" label="Attendance" icon={Fingerprint} tone={TONE.refLilac} />
      <QuickTile to="/owner/payments" label="Payments" icon={Wallet} count={waiting?.payments} tone={TONE.refPink} />
      <QuickTile to="/owner/registrations" label="Registrations" icon={ClipboardText} count={atRegistrations(waiting)} tone={TONE.refYellow} />
    </QuickTiles>
    </>
  )
}

/** The overview in outline: the quick tools, the money slab, then the small blocks. */
function DashboardSkeleton() {
  const b = 'rounded-[var(--radius-lg)] min-h-[var(--block-h)]'
  return (
    <div role="status" aria-busy="true" aria-label="Loading the overview" className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <Skel className="col-span-full h-32 rounded-[var(--radius-lg)]" />
      <Skel className={`${b} col-span-2 min-h-80 lg:col-start-3 lg:row-span-2 lg:row-start-2 lg:min-h-0`} i={1} />
      {[2, 3, 4, 5].map((i) => <Skel key={i} className={b} i={i} />)}
      <Skel className={`${b} col-span-2`} i={6} />
      <Skel className={`${b} col-span-2 max-lg:hidden`} i={7} />
    </div>
  )
}

export default function OwnerDashboardPage() {
  const overview = useOverview()
  // Every block fetches its own data. The page stays mounted (hidden) so they all fetch at once, and shows one
  // outline until the last has answered, so they appear together.
  const fetching = useIsFetching()
  const [ready, setReady] = useState(false)
  // Before the paint: a page whose numbers are already here never shows its outline for a frame (seen at the end of a swipe).
  useLayoutEffect(() => {
    if (!overview.isPending && fetching === 0) setReady(true)
  }, [overview.isPending, fetching])
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 8000)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      {!ready && <><PageHead title="Overview" /><DashboardSkeleton /></>}
      <div className={ready ? '' : 'hidden'} aria-hidden={!ready}>
        {/* No button here: Add person is the first quick tool below. */}
        <PageHead title="Overview" />

        {overview.isLoadingError && (
          <div role="alert" className="kit-tone-ink kit-card mb-2 rounded-[var(--radius-lg)] p-4 text-base">
            Couldn’t load the overview. <button onClick={() => overview.refetch()} className="min-h-11 underline">Try again</button>
          </div>
        )}

        {/* The day's numbers, then the slower ones. */}
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4" aria-busy={overview.isPending}>
            <TopCard />
            <div className="col-span-2 grid grid-cols-2 gap-[var(--tile-gap)]"><SmallFigures /></div>
          </div>
          <div className="order-first"><QuickTools /></div>
          <SlowerFigures />
          <PlansEnding />
          <MarkrTile />
        </div>
      </div>
    </>
  )
}
