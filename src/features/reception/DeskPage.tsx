import { CurrencyInr, MagnifyingGlass, UserPlus, UsersThree } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { Avatar } from '@/components/shared/ListCard'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { btn } from '@/components/shared/styles'
import { formatINR } from '@/lib/format'
import { useGymProfile } from '@/features/public/api'
import { shortDate, shortTime } from '@/lib/short'
import { useNow } from '@/lib/useNow'
import { useBirthdaysToday } from '../owner/dashboard-api'
import { todayIst } from '../owner/ist'
import { lengthText } from '../trainer/sessions'
import { ComingToday } from './ComingToday'
import { useDues, useRenewalsDue } from '../staff/billing-api'
import { birthdayText, dueText, planText, planToo } from '../staff/comms/wa-text'
import { plainContact } from './contactPlain'
import { useDesk, useFinancialSummary, useMemberSearch } from './reception-api'
import { followUps } from './follow-up'
import { useCapped } from './useCapped'
import { openNewBill, openRegister } from '@/features/staff/windows'

type Desk = NonNullable<ReturnType<typeof useDesk>['data']>
const daysTo = (day: string, today: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)

/** The thing the desk does most: find a member. */
function Search() {
  const [text, setText] = useState('')
  const query = text.trim()
  const search = useMemberSearch(query.length >= 2 ? query : '')
  const found = query.length >= 2 ? (search.data ?? []).slice(0, 4) : null
  return (
    <search className="flex min-w-0 flex-1 flex-col gap-2">
      <label className="kit-tone-ink kit-card flex h-14 shrink-0 items-center gap-3 rounded-full px-4 focus-within:outline focus-within:outline-2 focus-within:outline-accent">
        <MagnifyingGlass size={24} weight="bold" aria-hidden="true" />
        <span className="sr-only">Find a member</span>
        <input value={text} onChange={(e) => setText(e.target.value)} type="search" placeholder="Name, ID or phone" className="h-full min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none placeholder:text-muted-foreground" />
      </label>
      {found && (
        <ul aria-label="Members found" aria-live="polite" className="kit-tone-ink kit-card grid grid-cols-1 gap-2 rounded-[var(--radius-lg)] p-2 lg:grid-cols-2">
          {found.map((m) => (
            <li key={m.user_id}>
              <Link to={`/reception/members/${m.user_id}`} className="kit-row flex min-h-14 items-center gap-3 rounded-full px-2">
                <Avatar name={m.full_name ?? m.email} />
                <span className="min-w-0 truncate text-base font-bold">{m.full_name ?? m.email ?? 'Member'}</span>
              </Link>
            </li>
          ))}
          {found.length === 0 && <li className="p-2 text-base">{search.isFetching ? 'Searching…' : 'No match'}</li>}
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

/** Who to speak to: money owed and plans ending, one row a person. WhatsApp opens with the message written. */
function ToFollowUp({ today, gym }: { today: string; gym: string }) {
  const dues = useDues(null)
  // Leaves out anyone who has renewed already.
  const ending = useRenewalsDue(7)
  const failed = [dues, ending].filter((q) => q.isError)
  const people = followUps(ending.data ?? [], dues.data ?? [])
  const { shown, more } = useCapped(people, 5)
  const owed = (dues.data ?? []).reduce((sum, d) => sum + Number(d.balance), 0)
  return (
    <RowGroup title="To follow up" count={people.length} loading={dues.isPending || ending.isPending} empty="No money due, no plans ending">
      {failed.length > 0 && <li role="alert" className="text-base">Couldn’t load everyone. <button type="button" onClick={() => failed.forEach((q) => q.refetch())} className="min-h-11 underline">Try again</button></li>}
      {shown.map(({ id, name, phone, owes, plan }) => {
        const due = owes && daysTo(owes.dueOn, today)
        const left = plan && daysTo(plan.endsOn, today)
        const text = (owes ? dueText(name, owes.amount, owes.bills.join(' and '), shortDate(owes.dueOn), gym) : '')
          + (plan ? owes ? planToo(plan.name, left!) : planText(name, plan.name, left!, gym) : '')
        return (
          <li key={id} className="kit-tone-ink kit-card flex items-center rounded-[var(--radius-md)] pr-2">
            <Link to={`/reception/members/${id}`} className="kit-row flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 rounded-[inherit] py-3 pl-4 pr-1">
              <Avatar name={name} />
              <span className="min-w-0 flex-1 text-base leading-6">
                <span className="block truncate font-bold">{name}</span>
                {owes && <span className={`block ${due! <= 0 ? urgent : 'kit-note'}`}>{formatINR(owes.amount)} {due! < 0 ? `is ${-due!} ${due === -1 ? 'day' : 'days'} late` : due === 0 ? 'due today' : `due ${shortDate(owes.dueOn)}`}</span>}
                {plan && <span className={`block ${left! <= 0 ? urgent : 'kit-note'}`}>Plan ends {left! <= 0 ? 'today' : left === 1 ? 'tomorrow' : shortDate(plan.endsOn)}</span>}
              </span>
            </Link>
            <WhatsApp phone={phone} name={name} text={text} />
          </li>
        )
      })}
      {more}
      {owed > 0 && <li><Link to="/reception/dues" className={listEnd}>All dues, {formatINR(owed)}</Link></li>}
    </RowGroup>
  )
}

const urgent = 'font-bold text-[var(--danger)]'

/** Takes no room on a day without one. */
function Birthdays({ gym }: { gym: string }) {
  const born = useBirthdaysToday()
  const { shown, more } = useCapped(born.data ?? [], 4)
  if (!born.isError && !born.data?.length) return null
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
  return (
    <section aria-label="Today" className="mb-4 grid grid-cols-2 gap-2 lg:gap-4">
      <Block tone="blue" icon={UsersThree} label="In the gym" figure={desk?.occupancy != null ? String(desk.occupancy) : '–'} fit={taken} loading={loading} />
      <Block tone="lilac" label="Paid today" figure={taken} fit={taken} loading={paid.isPending} to="/reception/payments" />
    </section>
  )
}

/** The front desk home, a work screen: find a member, take a payment or add one; then who is here, who is coming and who
 *  to speak to. Pages the menu already lists get no tile here. */
export function DeskPage() {
  const desk = useDesk()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const now = useNow()
  const [today] = useState(todayIst)
  const [person, setPerson] = useState<string | null>(null)
  const data = desk.data
  return (
    <>
      <PersonSheet userId={person} base="/reception/members" onClose={() => setPerson(null)} />
      <PageHead title="Desk" />
      {desk.isError && <p role="alert" className="mb-4 text-base">Couldn’t load the desk. <button onClick={() => desk.refetch()} className="min-h-11 underline">Try again</button></p>}
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-start">
        <Search />
        <div className="grid shrink-0 grid-cols-2 gap-2">
          <button type="button" onClick={() => openNewBill()} className={btn('secondary', 'cta', 'min-w-0 lg:h-14')}><CurrencyInr weight="bold" aria-hidden="true" />Take payment</button>
          <button type="button" onClick={() => openRegister('MEMBER')} className={btn('primary', 'cta', 'min-w-0 lg:h-14')}><UserPlus weight="fill" aria-hidden="true" />Add member</button>
        </div>
      </div>
      <Today desk={data} loading={desk.isPending} today={today} />
      {/* Two columns on a small PC, three on a wide one, so the day fits one screen. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 xl:contents">
          {desk.isPending && <RowGroup title="Today’s visits" loading />}
          {data && <Visits desk={data} now={now} onPick={setPerson} />}
          <ComingToday base="/reception" />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <ToFollowUp today={today} gym={gym} />
          <Birthdays gym={gym} />
        </div>
      </div>
    </>
  )
}
