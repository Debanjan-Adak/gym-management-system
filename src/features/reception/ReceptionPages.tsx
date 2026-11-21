import { ChatText, Notepad, MagnifyingGlass, Megaphone, Plus, SignOut } from '@phosphor-icons/react'
import { useDeferredValue, useState } from 'react'
import { Link, useParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Dropdown } from '@/components/shared/Dropdown'
import { primaryBtn } from '@/components/shared/Field'
import { Figure } from '@/components/shared/Figure'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { RowLink } from '@/components/shared/RowLink'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { formatAgo, formatDate, formatDateTime, formatINR } from '@/lib/format'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { InvoicesPanel } from '../staff/InvoicesPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { ContactButtons } from '../staff/comms/ContactButtons'
import { MemberDetailsPanel } from '../staff/MemberDetailsPanel'
import { classLabel, useMemberDirectory } from '../staff/members-api'
import { addDays } from '../owner/ist'
import { useDesk, useFinancialSummary, useMemberSearch, useRecentPayments, todayIst } from './reception-api'

const SUB: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }
const EYEBROW = 'flex h-6 items-center text-base font-extrabold leading-none'
const dateOf = (d: string) => formatDate(`${d}T00:00:00+05:30`)

function Tile({ to, label, value, note }: { to?: string; label: string; value: string; note?: string }) {
  const body = (
    <>
      <p className={EYEBROW}>{label}</p>
      <Figure value={value} />
      <div className="mt-2 h-12 text-xs text-[var(--text-faint)] lg:text-sm">{note}</div>
    </>
  )
  const cls = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}

/** The front desk home: who is inside, memberships ending soon, requests waiting. */
export function DeskPage() {
  const desk = useDesk()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Desk</h1>
      {desk.isPending ? (
        <SkeletonCard className="tile rounded-[var(--radius-lg)]" />
      ) : desk.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load the desk. <button onClick={() => desk.refetch()} className="underline">Try again</button></p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
            <Tile label="In the gym now" value={desk.data.occupancy === null ? 'n/a' : String(desk.data.occupancy)} note="Live count" />
            <Tile to="/reception/members" label="Ending soon" value={String(desk.data.ending.length)} note="Memberships ending in 7 days" />
            <Tile to="/reception/registrations" label="To review" value={desk.data.pendingRegs === null ? 'n/a' : String(desk.data.pendingRegs)} note="New member requests" />
          </div>
          <div className="mb-4">
            <ListCard title="Inside now" empty={desk.data.inside.length === 0 ? 'Nobody is inside' : undefined}>
              {desk.data.inside.map((s) => (
                <ListItem
                  key={s.id}
                  to={`/reception/members/${s.member_user_id}`}
                  avatar={<Avatar name={s.name} />}
                  who={s.name}
                  action="checked in"
                  date={formatDateTime(s.check_in)}
                  ago={formatAgo(s.check_in)}
                />
              ))}
            </ListCard>
          </div>
          <ListCard title="Ending in the next 7 days" empty={desk.data.ending.length === 0 ? 'No memberships ending soon' : undefined}>
            {desk.data.ending.map((s) => (
              <ListItem
                key={s.id}
                to={`/reception/members/${s.member_user_id}`}
                avatar={<Avatar name={s.name} />}
                who={s.name}
                action="ends"
                target={dateOf(s.end_date)}
                date={s.plan_name_snapshot}
              />
            ))}
          </ListCard>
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
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Members</h1>
        <Link to="/reception/invitations" aria-label="New member" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <div className="relative mb-3">
        <MagnifyingGlass size={20} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          aria-label="Search members"
          placeholder="Search by name, email or phone"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-12 w-full rounded-md border border-[var(--border-strong)] bg-background pl-11 pr-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground"
        />
      </div>
      <div className="mb-3">
        <Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />
      </div>
      <div className="mb-4 overflow-x-auto">
        <FilterTabs
          label="Filter members"
          value={filter}
          onChange={setFilter}
          tabs={[
            { id: 'all', label: 'All', count: all.length },
            { id: 'ending', label: 'Ending soon', count: count('ending') },
            { id: 'expired', label: 'Expired', count: count('expired') },
            { id: 'noplan', label: 'No plan', count: count('noplan') },
            { id: 'inside', label: 'Inside', count: count('inside') },
          ]}
        />
      </div>
      <QueryList query={search} emptyTitle={query ? 'No member found' : 'No members yet'}>
        {(rows) => {
          const shown = rows.filter((m) => matches(m, filter)).sort((a, b) =>
            sort === 'ending' ? (a.sub_end ?? '9999').localeCompare(b.sub_end ?? '9999')
            : sort === 'status' ? (STATUS_ORDER[a.sub_status ?? ''] ?? 9) - (STATUS_ORDER[b.sub_status ?? ''] ?? 9)
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''))
          return (
            <ListCard empty={shown.length === 0 ? 'No members match this filter' : undefined}>
              {shown.map((m) => (
                <ListItem
                  key={m.user_id}
                  to={m.user_id}
                  avatar={<Avatar name={m.full_name ?? m.email} />}
                  who={m.full_name ?? m.email ?? 'Member'}
                  action={m.inside ? 'is in the gym' : undefined}
                  aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{m.sub_status ? (SUB[m.sub_status] ?? m.sub_status) : 'No plan'}</span>}
                  date={m.sub_plan && m.sub_end ? `${m.sub_plan} · ends ${dateOf(m.sub_end)}` : (m.phone ?? m.email)}
                />
              ))}
            </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}

/** One member for the front desk: sell or renew, freeze, cancel, payments and refunds. */
export function ReceptionMemberPage() {
  const { id } = useParams()
  const directory = useMemberDirectory()
  const me = directory.data?.find((m) => m.user_id === id)
  return (
    <>
      <h1 className="text-4xl font-black">{me?.full_name ?? me?.email ?? 'Member'}</h1>
      <p className="mb-4 mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {me && <span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm text-foreground">{classLabel(me)}</span>}
        {me?.email}
      </p>
      {me && <div className="mb-4"><ContactButtons phone={me.phone} /></div>}
      {me && <MemberDetailsPanel memberId={me.user_id} details={{ fullName: me.full_name, phone: me.phone, dob: me.date_of_birth, avatarPath: me.avatar_path }} />}
      {id && <MembershipPanel memberId={id} />}
      {id && <TrainerPanel memberId={id} />}
      {id && <InvoicesPanel memberId={id} printBase="/reception/invoices" />}
      {id && <div className="mt-4"><PaymentsPanel memberId={id} canVerify={false} /></div>}
    </>
  )
}

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
] as const

/** Money taken at the desk: by payment method, with refunds taken off. */
export function ReceptionPaymentsPage() {
  const recent = useRecentPayments()
  const [range, setRange] = useState<(typeof RANGES)[number]['value']>('today')
  const [today] = useState(todayIst)
  const from = range === 'today' ? today : addDays(today, range === 'week' ? -6 : -29)
  const q = useFinancialSummary(from, today)
  const total = (q.data ?? []).reduce((s, r) => s + Number(r.net), 0)
  return (
    <>
      <h1 className="mb-2 text-4xl font-black">Payments</h1>
      <div className="mb-4">
        <Dropdown label="Period" value={range} options={[...RANGES]} onChange={setRange} />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Tile label="Collected" value={q.data ? formatINR(total) : 'n/a'} note="After refunds" />
      </div>
      <QueryList query={q} emptyTitle="No payments in this period">
        {(rows) => (
          <ListCard title="By payment method">
            {rows.map((r) => (
              <ListItem
                key={r.payment_method}
                avatar={<Avatar name={r.payment_method.replace('_', ' ')} />}
                who={r.payment_method.replace('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                action={`${r.payments} ${r.payments === 1 ? 'payment' : 'payments'}`}
                aside={<span className="font-dot text-2xl leading-none">{formatINR(Number(r.net))}</span>}
                date={`Collected ${formatINR(Number(r.collected))}${Number(r.refunded) > 0 ? ` · refunded ${formatINR(Number(r.refunded))}` : ''}`}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
      <div className="mt-4">
        <ListCard title="Latest payments" empty={recent.data && recent.data.length === 0 ? 'No payments yet' : undefined}>
          {(recent.data ?? []).map((p) => (
            <ListItem
              key={p.id}
              to={`/reception/members/${p.member_user_id}`}
              avatar={<Avatar name={p.name} />}
              who={p.name}
              action="paid"
              target={<span className="font-dot text-xl leading-none">{formatINR(Number(p.amount))}</span>}
              aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{p.status === 'SUCCESS' ? 'Paid' : p.status === 'PENDING' ? 'Pending' : 'Failed'}</span>}
              date={`${formatDate(p.paid_at ?? p.created_at)} · ${p.payment_method.replace('_', ' ').toLowerCase()}`}
              ago={formatAgo(p.paid_at ?? p.created_at)}
            />
          ))}
        </ListCard>
      </div>
    </>
  )
}

export function ReceptionMorePage() {
  const { signOut, session } = useAuth()
  return (
    <>
      <h1 className="text-4xl font-black">More</h1>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}</p>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/reception/messages" label="Send messages" Icon={ChatText} /></li>
        <li><RowLink to="/reception/templates" label="Message templates" Icon={Notepad} /></li>
        <li><RowLink to="/reception/community" label="Community posts" Icon={Megaphone} /></li>
      </ul>
      <ChangePasswordForm />
      <button onClick={signOut} className={`${primaryBtn} mt-6 inline-flex w-full items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}
