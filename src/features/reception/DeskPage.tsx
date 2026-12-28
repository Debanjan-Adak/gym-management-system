import { Camera, ClipboardText, CurrencyInr, Fingerprint, MagnifyingGlass, UserPlus, UsersThree, Wallet } from '@phosphor-icons/react'
import { useDeferredValue, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { Avatar } from '@/components/shared/ListCard'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { QuickTile, QuickTiles } from '@/components/shared/QuickTile'
import { Sheet } from '@/components/shared/Sheet'
import { Unavailable } from '@/components/shared/Unavailable'
import { TONE } from '@/components/shared/StatTile'
import { btn } from '@/components/shared/styles'
import { formatINR } from '@/lib/format'
import { useGymProfile } from '@/features/public/api'
import { shortDate, shortTime } from '@/lib/short'
import { useNow } from '@/lib/useNow'
import { useWide } from '@/lib/useWide'
import { useFingerprintIds, useMemberDirectory } from '../staff/members-api'
import { searchMembers } from '../staff/member-search'
import { useBirthdaysToday } from '../owner/dashboard-api'
import { todayIst } from '../owner/ist'
import { lengthText } from '../trainer/sessions'
import { ComingToday } from './ComingToday'
import { useDues, useRecentlyEnded, useRenewalsDue } from '../staff/billing-api'
import { birthdayText, dueText, planText, planToo } from '../staff/comms/wa-text'
import { plainContact } from './contactPlain'
import { DOOR_REASON } from './door'
import { useDesk, useFinancialSummary, useRefusedToday } from './reception-api'
import { followUps, type FollowUp } from './follow-up'
import { useCapped } from './useCapped'
import { openNewBill, openRegister } from '@/features/staff/windows'
import { atRegistrations, useWaiting } from '@/features/staff/useWaiting'

type Desk = NonNullable<ReturnType<typeof useDesk>['data']>
const NEAR: Record<number, string> = { [-1]: 'yesterday', 0: 'today', 1: 'tomorrow' }
const daysTo = (day: string, today: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)

/** Find a member by name or ID (or their phone number). PC only. */
function Search() {
  const [text, setText] = useState('')
  const query = useDeferredValue(text.trim())
  const directory = useMemberDirectory()
  const ids = useFingerprintIds().data
  const found = query ? searchMembers(query, directory.data ?? [], (m) => ({ name: m.full_name ?? m.email, phone: m.phone, ids: ids?.get(m.user_id) })).slice(0, 4) : null
  return (
    <search className="flex min-w-0 flex-1 flex-col gap-2">
      <label className="kit-tone-ink kit-card flex h-14 shrink-0 items-center gap-3 rounded-full px-4 focus-within:outline focus-within:outline-2 focus-within:outline-accent">
        <MagnifyingGlass size={24} weight="bold" aria-hidden="true" />
        <span className="sr-only">Find a member</span>
        <input value={text} onChange={(e) => setText(e.target.value)} type="search" placeholder="Name or ID" className="h-full min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none placeholder:text-muted-foreground" />
      </label>
      {found && (
        <ul aria-label="Members found" aria-live="polite" className="kit-tone-ink kit-card grid grid-cols-1 gap-2 rounded-[var(--radius-lg)] p-2 lg:grid-cols-2">
          {found.map((m) => (
            <li key={m.user_id}>
              <Link to={`/reception/members/${m.user_id}`} className="kit-row flex min-h-14 items-center gap-3 rounded-full px-2">
                <Avatar name={m.full_name ?? m.email} path={m.avatar_path} />
                <span className="min-w-0 truncate text-base font-bold">{m.full_name ?? m.email ?? 'Member'}</span>
              </Link>
            </li>
          ))}
          {found.length === 0 && <li className="p-2 text-base">{directory.isPending ? 'Searching…' : 'No match'}</li>}
        </ul>
      )}
    </search>
  )
}

/** Today's visits. Who is still inside shows; those who left come after "Show all". */
function Visits({ desk, now, onPick }: { desk: Desk; now: number; onPick: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const open = new Set(desk.inside.map((s) => s.id))
  const inside = desk.inside.map((s) => ({ ...s, check_out: null as string | null }))
  const rows = [...inside, ...(desk.visits ?? []).filter((v) => !open.has(v.id))]
  const shown = all ? rows : inside.slice(0, 5)
  return (
    <RowGroup title="Today’s visits" count={rows.length} empty="No visits today">
      {rows.length > 0 && shown.length === 0 && <li className="kit-tone-ink kit-card kit-note rounded-[var(--radius-md)] p-4 text-base">No one is in the gym right now</li>}
      {shown.map((v) => (
        <Row
          key={v.id}
          mark={shortTime(v.check_in)}
          title={v.name}
          line={v.check_out ? `${shortTime(v.check_in)} to ${shortTime(v.check_out)}` : `${shortTime(v.check_in)}, ${lengthText(Math.max(0, Math.round((now - Date.parse(v.check_in)) / 60_000)))}`}
          avatar={<Avatar name={v.name} />}
          status={v.check_out ? { label: 'Left', tone: 'neutral' } : { label: 'In gym', tone: 'good' }}
          onClick={() => onPick(v.member_user_id)}
        />
      ))}
      {(all || rows.length > shown.length) && (
        <li><button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className={listEnd}>{all ? 'Show less' : `Show all ${rows.length}`}</button></li>
      )}
    </RowGroup>
  )
}

const listEnd = 'flex min-h-12 w-full items-center justify-center rounded-full text-base font-bold text-accent'

const WhatsApp = (p: { phone: string | null; name: string | null; text: string }) => <span className={plainContact}><ContactIcons {...p} only="whatsapp" /></span>

/** One person to speak to: what about, the button that settles it, and WhatsApp with the message written. */
function Person({ p, today, gym, children, action }: { p: FollowUp; today: string; gym: string; children: ReactNode; action: ReactNode }) {
  const left = p.plan && daysTo(p.plan.endsOn, today)
  const text = (p.owes ? dueText(p.name, p.owes.amount, p.owes.bills.join(' and '), shortDate(p.owes.dueOn), gym) : '')
    + (p.plan ? p.owes ? planToo(p.plan.name, left!) : planText(p.name, p.plan.name, left!, gym) : '')
  return (
    <li className="kit-tone-ink kit-card flex items-center rounded-[var(--radius-md)] pr-2">
      <Link to={`/reception/members/${p.id}`} className="kit-row flex min-h-[4.5rem] min-w-0 flex-1 flex-col justify-center rounded-[inherit] py-3 pl-4 pr-2 text-base leading-6">
        <span className="block truncate font-bold">{p.name}</span>
        {children}
      </Link>
      {action}
      <WhatsApp phone={p.phone} name={p.name} text={text} />
    </li>
  )
}

const Retry = ({ error, onClick }: { error: unknown; onClick: () => void }) => <li><Unavailable error={error} onRetry={onClick} /></li>

/** The two lists the desk works through: plans to renew, then money to collect. */
function ToDo({ today, gym, inside }: { today: string; gym: string; inside: Set<string> }) {
  const wide = useWide()
  const dues = useDues(null)
  // Leaves out anyone who has renewed already.
  const ending = useRenewalsDue(7)
  const ended = useRecentlyEnded(7)
  const failed = [ending, ended].filter((q) => q.isLoadingError)
  const { plans, money } = followUps([...(ended.data ?? []), ...(ending.data ?? [])], dues.data ?? [])
  // The day nearest today first, so someone gone a week does not push down a plan that ends today.
  const near = (p: FollowUp) => Math.abs(daysTo(p.plan!.endsOn, today))
  const { shown, more } = useCapped([...plans].sort((a, b) => near(a) - near(b)), wide ? 5 : 3)
  const owing = useCapped(money, wide ? money.length : 3)
  const owed = (dues.data ?? []).reduce((sum, d) => sum + Number(d.balance), 0)
  return (
    <>
      <RowGroup title="Plans ending or ended" count={ending.data && ended.data && plans.length} loading={ending.isPending || ended.isPending} empty="No plan ends this week">
        {failed.length > 0 && <Retry error={failed[0].error} onClick={() => failed.forEach((q) => q.refetch())} />}
        {shown.map((p) => {
          const left = daysTo(p.plan!.endsOn, today)
          return (
            <Person key={p.id} p={p} today={today} gym={gym} action={<button type="button" aria-label={`Renew ${p.name}’s plan`} onClick={() => openNewBill(p.id)} className={btn('secondary', 'sm')}>Renew</button>}>
              <span className={left <= 0 ? urgent : 'kit-note'}>{left < 0 ? 'Ended' : 'Ends'} {NEAR[left] ?? shortDate(p.plan!.endsOn)}</span>
              {(inside.has(p.id) || p.owes) && <span className="kit-note">{inside.has(p.id) && (p.owes ? 'In gym, ' : 'In gym')}{p.owes && <span className={urgent}>{inside.has(p.id) ? 'owes' : 'Owes'} {formatINR(p.owes.amount)}</span>}</span>}
            </Person>
          )
        })}
        {more}
      </RowGroup>
      <RowGroup title="Money due" count={dues.data && money.length} loading={dues.isPending} empty="Nobody owes money">
        {dues.isLoadingError && <Retry error={dues.error} onClick={() => dues.refetch()} />}
        {(wide ? money.slice(0, 5) : owing.shown).map((p) => {
          const { amount, dueOn, billId } = p.owes!
          const due = daysTo(dueOn, today)
          return (
            <Person key={p.id} p={p} today={today} gym={gym} action={<Link to={billId ? `/reception/bills?bill=${billId}` : `/reception/members/${p.id}`} aria-label={`Collect from ${p.name}`} className={btn('secondary', 'sm')}>Collect</Link>}>
              <span className={due <= 0 ? urgent : 'kit-note'}><span className={urgent}>{formatINR(amount)}</span>{due < 0 ? `, ${-due} ${due === -1 ? 'day' : 'days'} late` : due === 0 ? ', due today' : ` by ${shortDate(dueOn)}`}</span>
            </Person>
          )
        })}
        {!wide && owing.more}
        {wide && owed > 0 && <li><Link to="/reception/dues" className={listEnd}>All dues,<span className="ml-1 text-[var(--danger)]">{formatINR(owed)}</span></Link></li>}
      </RowGroup>
    </>
  )
}

const urgent = 'font-bold text-[var(--danger)]'

/** Someone is standing at the door. Shows only while there is a refusal nobody has sorted out. */
function Refused() {
  const door = useRefusedToday()
  const { shown, more } = useCapped(door.data ?? [], 3)
  if (door.isLoadingError) return <div className="mb-4"><Unavailable error={door.error} onRetry={() => void door.refetch()} /></div>
  if (!door.data?.length) return null
  return (
    <section aria-label="Refused at the door" className="mb-4">
      <h2 className="flex min-h-12 items-center text-lg font-extrabold">Refused at the door<span className="kit-note ml-2 tabular-nums">{door.data.length}</span></h2>
      <ul className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-x-4 xl:grid-cols-3">
        {shown.map((t) => {
          const name = t.member_name ?? t.member_email ?? `Fingerprint ${t.device_member_identifier}`
          const id = t.member_user_id
          return (
            <li key={t.id} className="kit-tone-ink kit-card flex items-center rounded-[var(--radius-md)] pr-4">
              <Link to={id ? `/reception/members/${id}` : '/reception/fingerprints'} className="kit-row flex min-h-[4.5rem] min-w-0 flex-1 flex-col justify-center rounded-[inherit] py-3 pl-4 pr-2 text-base leading-6">
                <span className="block truncate font-bold">{name}</span>
                <span className={urgent}>{DOOR_REASON[t.rejection_reason!]}, {shortTime(t.device_timestamp)}</span>
              </Link>
              {id && t.canRenew && <button type="button" aria-label={`Renew ${name}’s plan`} onClick={() => openNewBill(id)} className={btn('secondary', 'sm')}>Renew</button>}
              {!id && <Link to="/reception/fingerprints" aria-label={`Link ${name}`} className={btn('secondary', 'sm')}>Link</Link>}
            </li>
          )
        })}
        {more}
      </ul>
    </section>
  )
}

/** Takes no room on a day without one. */
function Birthdays({ gym }: { gym: string }) {
  const born = useBirthdaysToday()
  const { shown, more } = useCapped(born.data ?? [], 4)
  if (!born.isLoadingError && !born.data?.length) return null
  return (
    <RowGroup title="Birthdays today" count={born.data?.length} empty="Couldn’t load">
      {shown.map((b) => (
        <Row key={b.user_id} title={b.full_name ?? 'Member'} line={b.turns > 0 ? `Turns ${b.turns}` : undefined} avatar={<Avatar name={b.full_name} />} to={`/reception/members/${b.user_id}`}
          menu={<WhatsApp phone={b.phone} name={b.full_name} text={birthdayText(b.full_name, gym)} />} />
      ))}
      {more}
    </RowGroup>
  )
}

/** Two figures no list below gives: how full the gym is, and the money taken today. */
function Today({ desk, loading, today }: { desk: Desk | undefined; loading: boolean; today: string }) {
  const paid = useFinancialSummary(today, today)
  const taken = paid.data ? formatINR(paid.data.reduce((sum, r) => sum + Number(r.net), 0)) : '–'
  // What the cash drawer should hold from today.
  const cash = paid.data?.find((r) => r.payment_method === 'CASH')
  return (
    <section aria-label="Today" className="grid grid-cols-2 gap-[var(--tile-gap)]">
      <Block tone="blue" icon={UsersThree} label="In the gym" figure={desk?.occupancy != null ? String(desk.occupancy) : '–'} fit={taken} loading={loading} />
      <Block tone="money" label="Paid today" figure={taken} fit={taken} note={cash ? `Cash ${formatINR(Number(cash.net))}` : undefined} loading={paid.isPending} to="/reception/payments" />
    </section>
  )
}

/** Members who still need their photo taken. */
const usePhotoCount = () => useMemberDirectory().data?.filter((m) => m.member_class === 'ACTIVE' && !m.avatar_path).length

/** The owner's quick tools, for the desk: it has Fingerprints where the owner has Attendance. */
function QuickTools() {
  const waiting = useWaiting()
  const photos = usePhotoCount()
  return (
    <QuickTiles label="Quick tools">
      <QuickTile onClick={() => openRegister('MEMBER')} label="Add member" icon={UserPlus} tone={TONE.refOrange} />
      <QuickTile to="/reception/photos" label="Take photos" icon={Camera} count={photos} tone={TONE.refBlue} />
      <QuickTile to="/reception/registrations?tab=fingers" label="Fingerprints" icon={Fingerprint} count={waiting?.fingerprints} tone={TONE.refLilac} />
      <QuickTile to="/reception/payments" label="Payments" icon={Wallet} count={waiting?.payments} tone={TONE.refPink} />
      <QuickTile to="/reception/registrations" label="Registrations" icon={ClipboardText} count={atRegistrations(waiting)} tone={TONE.refYellow} />
    </QuickTiles>
  )
}

/** A phone's tiles: photos first (its main job there), what waits, and how many are in; a tap shows who. */
function PhoneTiles({ desk, loading, now, onPick }: { desk: Desk | undefined; loading: boolean; now: number; onPick: (id: string) => void }) {
  const waiting = useWaiting()
  const photos = usePhotoCount()
  const [who, setWho] = useState(false)
  return (
    <div className="mb-4 flex flex-col gap-[var(--tile-gap)]">
      <QuickTile to="/reception/photos" label="Take photos" icon={Camera} count={photos} tone={TONE.refBlue} />
      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <QuickTile to="/reception/registrations" label="Registrations" icon={ClipboardText} count={atRegistrations(waiting)} tone={TONE.refYellow} />
        <QuickTile to="/reception/registrations?tab=fingers" label="Fingerprints" icon={Fingerprint} count={waiting?.fingerprints} tone={TONE.refLilac} />
      </div>
      <Block tone="pink" icon={UsersThree} label="In the gym now" figure={desk?.occupancy != null ? String(desk.occupancy) : '–'} loading={loading} onOpen={desk ? () => setWho(true) : undefined} />
      <Sheet open={who} onClose={() => setWho(false)} title="In the gym">
        {desk && <Visits desk={desk} now={now} onPick={onPick} />}
      </Sheet>
    </div>
  )
}

/** The front desk home. A phone: take a payment or add a member, photos, what waits, who is in, plans ending and money
 *  due. A PC adds search, the door, today's visits, who is coming and birthdays. */
export function DeskPage() {
  const desk = useDesk()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const now = useNow()
  // Read again each minute with `now`, so a Desk left open overnight moves on to the new day.
  const today = todayIst()
  const [person, setPerson] = useState<string | null>(null)
  const data = desk.data
  const wide = useWide()
  return (
    <>
      <PageHead title="Desk" />
      {desk.isLoadingError && <div className="mb-4"><Unavailable error={desk.error} onRetry={() => void desk.refetch()} /></div>}
      <div className="@container mb-4 flex flex-col gap-4 lg:flex-row lg:items-start">
        {wide && <Search />}
        <div className="grid shrink-0 grid-cols-2 gap-2 @max-[14em]:grid-cols-1">
          <button type="button" onClick={() => openNewBill()} className={btn('secondary', 'cta', 'min-w-0 lg:h-14')}><CurrencyInr weight="bold" aria-hidden="true" />Take payment</button>
          <button type="button" onClick={() => openRegister('MEMBER')} className={btn('primary', 'cta', 'min-w-0 lg:h-14')}><UserPlus weight="fill" aria-hidden="true" />Add member</button>
        </div>
      </div>
      {wide ? (
        <>
          {/* One row on a wide PC, so the lists stay high on the page. */}
          <div className="mb-4 grid gap-[var(--tile-gap)] xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2 xl:[&>nav]:h-full xl:[&_.kit-quick]:h-full"><QuickTools /></div>
            <Today desk={data} loading={desk.isPending} today={today} />
          </div>
          <Refused />
        </>
      ) : <PhoneTiles desk={data} loading={desk.isPending} now={now} onPick={setPerson} />}
      {/* What needs doing comes first, then who is here. Two columns on a small PC, three on a wide one. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 xl:contents">
          <ToDo today={today} gym={gym} inside={new Set(data?.inside.map((s) => s.member_user_id))} />
        </div>
        {wide && <div className="flex min-w-0 flex-col gap-4">
          {desk.isPending && <RowGroup title="Today’s visits" loading />}
          {data && <Visits desk={data} now={now} onPick={setPerson} />}
          <ComingToday base="/reception" />
          <Birthdays gym={gym} />
        </div>}
      </div>
      <PersonSheet userId={person} base="/reception/members" onClose={() => setPerson(null)} />
    </>
  )
}
