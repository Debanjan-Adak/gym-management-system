import { ArrowRight, Cake, ChartLineUp, ChatCircleText, ClipboardText, Fingerprint, IdentificationCard, Money, UserPlus, Wallet, WhatsappLogo } from '@phosphor-icons/react'
import { MarkrTile } from './MarkrAnalysis'
import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Block, PageHead, PillBars, Row, RowGroup } from '@/components/kit'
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
import { useWaiting } from '../staff/useWaiting'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { waHref } from '@/lib/contact'
import { useWide } from '@/lib/useWide'
import { plainContact } from '../reception/contactPlain'
import { birthdayText, planText } from '../staff/comms/wa-text'
import { SlidePager } from '@/components/shared/SlidePager'
import { SlideButton } from '../member/SlideButton'
import { calm } from '@/lib/motion'
import { useAllComplaints, useDirectory, useMovement, useOverview, useRevenueSeries, type Grain } from './api'
import { useBirthdaysToday, useMemberClasses, useMemberCounts, useToday } from './dashboard-api'
import { BusyHoursTile } from './UtilizationChart'
import { openRegister } from '@/features/staff/windows'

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
const NOW: Record<Grain, string> = { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }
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
      tone="blue" size="tall" icon={ChartLineUp} label="Net revenue" to="/owner/payments" loading={isPending} figure={value} className="max-lg:!min-h-0"
      note={isError ? 'Couldn’t load' : change === null ? NOW[grain] : <Trend direction={change > 0 ? 'up' : change < 0 ? 'down' : 'level'} value={`${Math.abs(change)}%`}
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
  const words = 'line-clamp-3 break-words pb-1 text-3xl font-black leading-[1.25]'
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
  const owing = new Set(dues.data?.map((d) => d.member_user_id)).size
  const inside = o?.occupancy == null ? dash : String(o.occupancy)
  const active = o?.activeSubs == null ? dash : String(o.activeSubs)
  const fit = [collected, owed].reduce((a, b) => (b.length > a.length ? b : a))
  return (
    <>
      <Block tone="orange" icon={Money} label="Collected" to="/owner/payments" loading={today.isPending} figure={collected} fit={fit} note={today.isLoadingError ? 'Couldn’t load' : 'Today'} />
      <Block tone="yellow" label="To collect" to="/owner/dues" loading={dues.isPending} figure={owed} fit={fit}
        note={dues.isLoadingError ? 'Couldn’t load' : owing === 0 ? 'Nobody owes' : `${owing} ${owing === 1 ? 'member' : 'members'}`} />
      <Block tone="lilac" icon={Fingerprint} label="Inside now" to="/owner/attendance" loading={overview.isPending} figure={inside} unit={o?.capacity ? `/ ${o.capacity}` : undefined}
        note={t ? `${t.visits} ${t.visits === 1 ? 'visit' : 'visits'} today` : undefined} />
      <Block tone="pink" icon={IdentificationCard} label="Members" to="/owner/members" loading={overview.isPending} figure={active} note="With a plan" />
    </>
  )
}

/** Busy hours and who joined this month. A PC adds the open complaints and today's birthdays; on a phone those are pages of
 *  the top card. With no complaint open, the new members take the whole place on a PC with their months. */
function SlowerFigures() {
  const { data, isPending, isLoadingError: isError } = useMovement('month', 6)
  const open = useWaiting()?.complaints ?? 0
  const now = data?.[data.length - 1]
  const wide = useWide()
  const big = wide && !open
  return (
    <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <div className="grid lg:col-span-2 lg:row-span-2"><BusyHoursTile /></div>
      <Block
        tone="brown" size={big ? 'wide' : undefined} icon={UserPlus} label="Joined" to="/owner/reports?report=movement" loading={isPending} className={big ? 'col-span-2' : ''}
        figure={now ? String(now.new_members) : dash}
        note={isError ? 'Couldn’t load' : now?.churned ? `${now.churned} did not renew` : 'This month'}
        visual={big && data && data.length > 1 && <PillBars caption="New members by month" data={data.map((m) => ({ label: LABEL.month(new Date(`${m.bucket}T00:00:00Z`)), value: m.new_members }))} />}
      />
      {wide && open > 0 && <Block tone="yellow" icon={ChatCircleText} label="Complaints" to="/owner/complaints" figure={String(open)} note="To answer" />}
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
        note={birthdays.isLoadingError ? 'Couldn’t load' : born.length === 0 ? 'Nobody today' : born.length === 1 ? first : `${first} +${born.length - 1}`}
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
  return (
    <QuickTiles label="Quick tools">
      {/* Add member and Registrations sound alike, so they sit at opposite ends. */}
      <QuickTile onClick={() => openRegister('MEMBER')} label="Add member" icon={UserPlus} tone={TONE.refOrange} />
      <QuickTile to="/owner/attendance" label="Attendance" icon={Fingerprint} tone={TONE.refLilac} />
      <QuickTile to="/owner/payments" label="Payments" icon={Wallet} count={waiting?.payments} tone={TONE.refPink} />
      <QuickTile to="/owner/registrations" label="Registrations" icon={ClipboardText} count={waiting?.registrations} tone={TONE.refYellow} />
    </QuickTiles>
  )
}

const shortDay = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

/** Plans ending soon. Shows only when there is one. */
function People() {
  const classes = useMemberClasses()
  const counts = useMemberCounts().data
  const phones = useDirectory()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [all, setAll] = useState(false)
  const risky = (classes.data ?? []).filter((m) => m.member_class === 'ACTIVE' && m.days_left >= 0 && m.days_left <= 7).sort((a, b) => a.days_left - b.days_left)
  const later = counts?.ends_8_15 ?? 0
  if (!classes.isLoadingError && risky.length === 0 && later === 0) return null
  const link = 'kit-row flex min-h-12 w-full items-center justify-between gap-2 text-left text-base font-bold'
  return (
        <div id="at-risk" className="grid min-w-0 grid-cols-1 scroll-mt-4">
          <RowGroup title="Plans ending" count={risky.length} empty={classes.isLoadingError ? 'Couldn’t load' : 'None this week'}
            action={{ label: 'View all members ending soon', Icon: ArrowRight, to: '/owner/members?show=ends-0-3' }}>
            {(all ? risky : risky.slice(0, 5)).map((m) => (
              <Row key={m.user_id} to={`/owner/members/${m.user_id}`} avatar={<Avatar name={m.full_name} />} title={m.full_name || 'Member'}
                line={`${m.plan_name} · ends ${shortDay(m.end_date)}`} status={{ label: m.days_left === 0 ? 'Today' : `${m.days_left + 1} days`, tone: m.days_left <= 3 ? 'bad' : 'warn' }}
                menu={<span className={plainContact}><ContactIcons phone={phones.data?.get(m.user_id)?.phone} name={m.full_name} text={planText(m.full_name, m.plan_name, m.days_left, gym)} only="whatsapp" /></span>} />
            ))}
            {risky.length > 5 && <li><button type="button" onClick={() => setAll((v) => !v)} className={link}>{all ? 'Show fewer' : `Show all ${risky.length}`}</button></li>}
            {later > 0 && <li><Link to="/owner/members?show=ends-8-15" className={link}>{later} more within 15 days<ArrowRight size={20} weight="bold" aria-hidden="true" /></Link></li>}
          </RowGroup>
        </div>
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
  useEffect(() => {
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
        {/* No button here: Add member is the first quick tool below. */}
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
          <People />
          <MarkrTile />
        </div>
      </div>
    </>
  )
}
