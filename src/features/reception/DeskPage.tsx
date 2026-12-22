import { NoValue } from '@/components/shared/NoValue'
import { ClipboardText, CurrencyInr, MagnifyingGlass, UserPlus, UsersThree, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { DotColumns, PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { QuickTile, QuickTiles } from '@/components/shared/QuickTile'
import { TONE } from '@/components/shared/StatTile'
import { btn, tagCls } from '@/components/shared/styles'
import { shortDate, shortTime } from '@/lib/short'
import { useNow } from '@/lib/useNow'
import { todayIst } from '../owner/ist'
import { TimeRail } from '../trainer/TimeRail'
import { ComingToday } from './ComingToday'
import { useDesk, useMemberSearch } from './reception-api'
import { useCapped } from './useCapped'

type Desk = NonNullable<ReturnType<typeof useDesk>['data']>
const daysTo = (day: string, today: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
const hourOf = (at: string | number) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date(at)))

/** Check-ins per hour for the twelve hours up to now (fewer early in the day), from today's visits. */
function byHour(visits: { check_in: string }[], now: number) {
  const hours = visits.map((v) => hourOf(v.check_in))
  const last = hourOf(now)
  const first = Math.max(0, last - 11, Math.min(last - 5, ...hours))
  return Array.from({ length: last - first + 1 }, (_, i) => ({ label: `${(first + i) % 12 || 12}`, value: hours.filter((h) => h === first + i).length }))
}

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

/** The one colour block besides the tiles: how many are in, beside today's check-ins by hour. */
function Inside({ count, loading, hours }: { count: number | null | undefined; loading: boolean; hours: { label: string; value: number }[] | null }) {
  return (
    <section aria-label="In the gym" aria-busy={loading || undefined} className={`kit-tone-blue kit-card kit-enter flex h-34 min-w-0 flex-1 items-center gap-6 rounded-[var(--radius-lg)] p-4 ${loading ? 'skeleton tile-loading' : ''}`}>
      <div className="flex shrink-0 flex-col justify-between self-stretch">
        <p className="text-base font-bold leading-5">In the gym</p>
        <p className="dot-num text-6xl">{loading ? '' : (count ?? <NoValue />)}</p>
      </div>
      {hours && <div className="min-w-0 flex-1"><DotColumns caption="Check-ins today by hour" data={hours} highlight={hours.length - 1} maxDots={4} /></div>}
    </section>
  )
}

/** Everyone who came today, and anyone still inside from before: still inside first. */
function Arrivals({ desk, now, onPick }: { desk: Desk; now: number; onPick: (id: string) => void }) {
  const open = new Set(desk.inside.map((s) => s.id))
  const rows = [
    ...desk.inside.map((s) => ({ ...s, check_out: null as string | null })),
    ...(desk.visits ?? []).filter((v) => !open.has(v.id)),
  ]
  const { shown, more } = useCapped(rows, 7)
  const tag = (out: string | null) => <span className={tagCls(out ? 'neutral' : 'good')}>{out ? 'Left' : 'In gym'}</span>
  return (
    <div className="flex min-w-0 flex-col lg:order-last lg:col-span-2">
      <RowGroup title="Today’s visits" count={rows.length} empty="No visits today" className="flex-1">
        {shown.map((v) => (
          <li key={v.id} className="kit-tone-ink kit-card rounded-[var(--radius-md)]">
            <button type="button" onClick={() => onPick(v.member_user_id)} className="kit-row flex min-h-[4.5rem] w-full items-center gap-3 rounded-[inherit] px-4 py-3 text-left">
              <Avatar name={v.name} />
              <span className="min-w-0 flex-1 lg:flex-none lg:basis-[40%]">
                <span className="block truncate text-base font-bold leading-6">{v.name}</span>
                <span className="kit-note block truncate text-base leading-6 lg:hidden">In at {shortTime(v.check_in)}</span>
              </span>
              <span className="hidden min-w-0 flex-1 lg:block">
                <TimeRail from={v.check_in} to={v.check_out ?? new Date(now).toISOString()} end={v.check_out ? undefined : 'now'} />
              </span>
              <span className="flex shrink-0 justify-end lg:w-24">{tag(v.check_out)}</span>
            </button>
          </li>
        ))}
        {more}
      </RowGroup>
    </div>
  )
}

function Ending({ desk, today }: { desk: Desk; today: string }) {
  const { shown, more } = useCapped(desk.ending, 4)
  return (
    <RowGroup title="Plans ending" count={desk.ending.length} empty="No plans ending">
      {shown.map((s) => {
        const n = daysTo(s.end_date, today)
        return (
          <Row
            key={s.id}
            title={s.name}
            line={`Ends ${shortDate(s.end_date)}`}
            avatar={<Avatar name={s.name} />}
            status={{ label: n <= 0 ? 'Today' : n === 1 ? '1 day' : `${n} days`, tone: n <= 1 ? 'bad' : 'warn' }}
            to={`/reception/members/${s.member_user_id}`}
          />
        )
      })}
      {more}
    </RowGroup>
  )
}

/** The front desk home: a work screen. Search and the next action, who is inside, today's arrivals, who is coming and
 *  whose plan is ending. */
export function DeskPage() {
  const desk = useDesk()
  const now = useNow()
  const [today] = useState(todayIst)
  const [person, setPerson] = useState<string | null>(null)
  const data = desk.data
  const hours = data?.visits?.length ? byHour(data.visits, now) : null
  return (
    <>
      <PersonSheet userId={person} base="/reception/members" onClose={() => setPerson(null)} />
      <PageHead title="Desk" />
      {desk.isError && <p role="alert" className="mb-4 text-base">Couldn’t load the desk. <button onClick={() => desk.refetch()} className="min-h-11 underline">Try again</button></p>}
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-start">
        <Search />
        <Link to="/reception/bills/new" className={btn('primary', 'lg', 'lg:h-14')}><CurrencyInr size={20} weight="bold" aria-hidden="true" />Take payment</Link>
      </div>
      {/* PC: the tiles and who is inside share one line. */}
      <div className="mb-4 flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 lg:shrink-0">
          <QuickTiles>
            <QuickTile to="/reception/invitations?add=1" label="Add member" icon={UserPlus} tone={TONE.refOrange} />
            <QuickTile to="/reception/registrations" label="Registrations" icon={ClipboardText} count={data?.pendingRegs ?? 0} tone={TONE.refLilac} />
            <QuickTile to="/reception/members" label="Members" icon={UsersThree} tone={TONE.refPink} />
            <QuickTile to="/reception/payments" label="Payments" icon={Wallet} tone={TONE.refYellow} />
          </QuickTiles>
        </div>
        <Inside count={data?.occupancy} loading={desk.isPending} hours={hours} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {desk.isPending && <RowGroup title="Today’s visits" loading skeletonRows={5} className="lg:col-span-2" />}
        {data && (
          <>
            <Arrivals desk={data} now={now} onPick={setPerson} />
            <ComingToday base="/reception" />
            <Ending desk={data} today={today} />
          </>
        )}
      </div>
    </>
  )
}
