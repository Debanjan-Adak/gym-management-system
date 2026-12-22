import { DataToolbar } from '@/components/shared/DataTable'
import { StatGridSkeleton, TableSkeleton } from '@/components/shared/Skeleton'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { Ranking, ChatText, ClockCountdown, CurrencyInr, QrCode, Megaphone, Plus, Receipt, SignOut } from '@phosphor-icons/react'
import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { dangerBtn } from '@/components/shared/Field'
import { StatTile, TONE } from '@/components/shared/StatTile'
import { Amount, Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { formatDuration } from '@/lib/format'
import { shortDate, shortTime } from '@/lib/short'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { QuickTile } from '@/components/shared/QuickTile'
import { ClipboardText, Users, UserPlus, Wallet } from '@phosphor-icons/react'
import { idLabel, useFingerprintIds } from '../staff/members-api'
import { addDays, todayIst } from '../owner/ist'
import { ComingToday } from './ComingToday'
import MemberDetailPage from '../owner/MemberDetailPage'
import { useMemberPanel } from '../owner/MemberPanel'
import { useDesk, useMemberSearch } from './reception-api'
import { TrainerPasswords } from './TrainerPasswords'
import { btn } from '@/components/shared/styles'

const SUB: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }
const daysTo = (day: string, today: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
const val = 'whitespace-nowrap text-sm font-semibold tabular-nums'

/** The front desk home: who is inside, memberships ending soon, requests waiting. */
export function DeskPage() {
  const desk = useDesk()
  const [today] = useState(todayIst)
  const [person, setPerson] = useState<string | null>(null)
  return (
    <>
      <PersonSheet userId={person} base="/reception/members" onClose={() => setPerson(null)} />
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Desk</h1>
        <AddMemberButton to="/reception/invitations?add=1" />
      </div>
      {desk.isPending ? (
        <StatGridSkeleton tiles={4} label="Loading the desk" />
      ) : desk.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load the desk. <button onClick={() => desk.refetch()} className="underline">Try again</button></p>
      ) : (
        <>
          <div className="tile-grid mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
            <StatTile label="In the gym now" value={desk.data.occupancy === null ? '–' : String(desk.data.occupancy)} note="Live count" className={TONE.refBlue} />
            {/* Pastel palette tiles, no two alike side by side. */}
            <StatTile to="/reception/registrations" label="To review" value={desk.data.pendingRegs === null ? '–' : String(desk.data.pendingRegs)} note="New members" className={TONE.refBrown} />
            <StatTile to="/reception/members" label="Ending soon" value={String(desk.data.ending.length)} note="Next 7 days" className={`col-span-2 lg:col-span-1 ${TONE.refPink}`} />
          </div>
          {/* The desk's quick tools, in the same tiles as the owner's Overview. */}
          <section aria-label="Quick tools" className="tile-grid mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
            <QuickTile to="/reception/invitations?add=1" label="Add member" icon={UserPlus} tone={TONE.refOrange} />
            <QuickTile to="/reception/registrations" label="Registrations" icon={ClipboardText} count={desk.data.pendingRegs ?? 0} tone={TONE.refLilac} />
            <QuickTile to="/reception/members" label="Members" icon={Users} tone={TONE.refPink} />
            <QuickTile to="/reception/pay" label="Payments" icon={Wallet} tone={TONE.refYellow} />
          </section>
          {/* PC: who is inside and who is ending side by side. */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
          <div>
            <ListCard title="Inside now" empty={desk.data.inside.length === 0 ? 'Nobody is inside' : undefined}>
              {desk.data.inside.map((s) => (
                <CompactRow
                  key={s.id}
                  onSelect={() => setPerson(s.member_user_id)}
                  avatar={<Avatar name={s.name} />}
                  title={s.name}
                  meta={`In since ${shortTime(s.check_in)}`}
                  value={<Amount value={formatDuration(s.check_in, new Date().toISOString())} />}
                />
              ))}
            </ListCard>
          </div>
          <ComingToday base="/reception" />
          <ListCard title="Ending in the next 7 days" empty={desk.data.ending.length === 0 ? 'No memberships ending soon' : undefined}>
            {desk.data.ending.map((s) => {
              const n = daysTo(s.end_date, today)
              return (
                <CompactRow
                  key={s.id}
                  to={`/reception/members/${s.member_user_id}`}
                  avatar={<Avatar name={s.name} />}
                  title={s.name}
                  meta={`${s.plan_name_snapshot}, ends ${shortDate(s.end_date)}`}
                  // Ends today or tomorrow: the warm tag; later in the week: plain.
                  value={n <= 1 ? <RowTag tone="bad">{n <= 0 ? 'Today' : '1 day'}</RowTag> : <Amount value={`${n} days`} />}
                />
              )
            })}
          </ListCard>
          </div>
        </>
      )}
    </>
  )
}

type Filter = 'all' | 'ending' | 'expired' | 'noplan' | 'inside'
type Sort = 'name' | 'ending' | 'status'
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'ending', label: 'Ending soonest' },
  { value: 'status', label: 'Plan status' },
] as const
const STATUS_ORDER: Record<string, number> = { ACTIVE: 0, FROZEN: 1, SCHEDULED: 2, EXPIRED: 3 }

/** Find a member by name, email or phone, and narrow the list by membership state. */
export function ReceptionMembersPage() {
  const [text, setText] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('name')
  const [today] = useState(todayIst)
  const query = useDeferredValue(text.trim())
  const search = useMemberSearch(query)
  const fingerIds = useFingerprintIds()
  const panel = useMemberPanel(true)

  const week = addDays(today, 7)
  const matches = (m: NonNullable<typeof search.data>[number], f: Filter) =>
    f === 'all' ? true
    : f === 'ending' ? m.sub_status === 'ACTIVE' && !!m.sub_end && m.sub_end <= week
    : f === 'expired' ? m.sub_status === 'EXPIRED'
    : f === 'noplan' ? !m.sub_status
    : m.inside
  const all = search.data ?? []
  const count = (f: Filter) => all.filter((m) => matches(m, f)).length

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Members</h1>
        <Link to="/reception/invitations" aria-label="New member" className={btn('primary', 'icon', 'shrink-0')}>
          <Plus size={22} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <DataToolbar
        search={text}
        onSearch={setText}
        placeholder="Search name, ID, phone or email"
        status={{ value: filter, onChange: (v) => setFilter(v as typeof filter), options: [
          { value: 'all', label: 'All', count: all.length },
          { value: 'ending', label: 'Ending soon', count: count('ending') },
          { value: 'expired', label: 'Expired', count: count('expired') },
          { value: 'noplan', label: 'No plan', count: count('noplan') },
          { value: 'inside', label: 'Inside', count: count('inside') },
        ] }}
        filters={<Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />}
      />
      <div onClickCapture={panel.onClickCapture}>
      <QueryList skeleton={<TableSkeleton toolbar={false} phoneList cols={6} />} query={search} emptyTitle={query ? 'No member found' : 'No members yet'}>
        {(rows) => {
          const shown = rows.filter((m) => matches(m, filter)).sort((a, b) =>
            sort === 'ending' ? (a.sub_end ?? '9999').localeCompare(b.sub_end ?? '9999')
            : sort === 'status' ? (STATUS_ORDER[a.sub_status ?? ''] ?? 9) - (STATUS_ORDER[b.sub_status ?? ''] ?? 9)
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''))
          return (
            <ListCard empty={shown.length === 0 ? 'No members match this filter' : undefined}>
              {shown.map((m) => (
                <CompactRow
                  key={m.user_id}
                  to={m.user_id}
                  avatar={<Avatar name={m.full_name ?? m.email} />}
                  title={m.full_name ?? m.email ?? 'Member'}
                  phone={m.phone ?? null}
                  tag={m.inside ? <RowTag tone="good">In gym</RowTag>
                    : !m.sub_status ? <RowTag>No plan</RowTag>
                    : m.sub_status === 'ACTIVE' ? undefined
                    : <RowTag tone={m.sub_status === 'EXPIRED' ? 'bad' : m.sub_status === 'FROZEN' ? 'info' : 'neutral'}>{SUB[m.sub_status] ?? m.sub_status}</RowTag>}
                  meta={[idLabel(fingerIds.data?.get(m.user_id)), m.sub_plan && m.sub_end ? `${m.sub_plan} · ends ${shortDate(m.sub_end)}` : (m.phone ?? m.email ?? '–')].filter(Boolean).join(' · ')}
                  value={sort === 'ending' && m.sub_end ? <span className={val}>{shortDate(m.sub_end)}</span> : undefined}
                />
              ))}
            </ListCard>
          )
        }}
      </QueryList>
      </div>
      {panel.element}
    </>
  )
}

/** One member for the front desk: sell or renew, freeze, cancel, payments and refunds. */
/** The front desk sees the same member page as the owner (profile, health, money, visits), minus the owner-only actions. */
export function ReceptionMemberPage() {
  return <MemberDetailPage desk />
}

export { ReceptionPaymentsPage } from './ReceptionPayments'

export function ReceptionMorePage() {
  const { signOut, session } = useAuth()
  return (
    // PC: a readable column, not rows and fields stretched across the whole screen.
    <div className="lg:max-w-2xl">
      {/* Own box, so the room kept for the bell applies to the title only, not the whole column. */}
      <div>
        <h1 className="text-4xl font-black">More</h1>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}</p>
      </div>
      <h2 className="mb-2 text-lg font-extrabold">People and entry</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/reception/invitations" label="Invite links" Icon={QrCode} tone="--group-people" /></li>
      </ul>
      <TrainerPasswords />
      <h2 className="mb-2 text-lg font-extrabold">Billing</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/reception/payments" label="Payments" Icon={CurrencyInr} tone="--group-money" /></li>
        <li><RowLink to="/reception/bills" label="Bills" Icon={Receipt} tone="--group-money" /></li>
        <li><RowLink to="/reception/dues" label="Dues" Icon={ClockCountdown} tone="--group-money" /></li>
        <li><RowLink to="/reception/pay" label="My pay slip" Icon={Receipt} tone="--group-money" /></li>
      </ul>
      <h2 className="mb-2 text-lg font-extrabold">Messages</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/reception/messages" label="Send messages" Icon={ChatText} tone="--group-messages" /></li>
        <li><RowLink to="/reception/community" label="Community posts" Icon={Megaphone} tone="--group-messages" /></li>
        <li><RowLink to="/reception/leaderboard" label="Leaderboard" Icon={Ranking} tone="--group-messages" /></li>
      </ul>
      <AccountSettings />
      <button onClick={signOut} className={`${dangerBtn} mt-8 inline-flex items-center justify-center gap-2 lg:w-full`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </div>
  )
}
