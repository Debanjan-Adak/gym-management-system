import { SearchField } from '@/components/shared/SearchField'
import { StatGridSkeleton } from '@/components/shared/Skeleton'
import { ProfileFacts } from '@/features/staff/ProfileFacts'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { ChatText, ClockCountdown, CurrencyInr, QrCode, Megaphone, Plus, Receipt, SignOut, SlidersHorizontal } from '@phosphor-icons/react'
import { useDeferredValue, useState } from 'react'
import { Link, useParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Dropdown } from '@/components/shared/Dropdown'
import { primaryBtn } from '@/components/shared/Field'
import { StatTile, TONE } from '@/components/shared/StatTile'
import { Amount, Avatar, CompactRow, ListCard, RowTag, StatStrip } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { formatDuration, formatINR } from '@/lib/format'
import { shortDate, shortTime } from '@/lib/short'
import { MembershipPanel } from '../staff/MembershipPanel'
import { PaymentsPanel } from '../staff/PaymentsPanel'
import { InvoicesPanel } from '../staff/InvoicesPanel'
import { TrainerPanel } from '../staff/TrainerPanel'
import { ContactButtons } from '../staff/comms/ContactButtons'
import { MemberDetailsPanel } from '../staff/MemberDetailsPanel'
import { QuickTile } from '@/components/shared/QuickTile'
import { ClipboardText, Users, UserPlus, Wallet } from '@phosphor-icons/react'
import { classLabel, idLabel, useFingerprintIds, useMemberDirectory } from '../staff/members-api'
import { addDays, todayIst } from '../owner/ist'
import { useDesk, useFinancialSummary, useMemberSearch, useRecentPayments } from './reception-api'

const SUB: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }
const methodLabel = (m: string) => { const t = m.replace('_', ' '); return t.length <= 4 ? t : t.toLowerCase().replace(/^./, (c) => c.toUpperCase()) }
const daysTo = (day: string, today: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
const val = 'whitespace-nowrap text-sm font-semibold tabular-nums'

/** The front desk home: who is inside, memberships ending soon, requests waiting. */
export function DeskPage() {
  const desk = useDesk()
  const [today] = useState(todayIst)
  return (
    <>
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
            <StatTile label="In the gym now" value={desk.data.occupancy === null ? '–' : String(desk.data.occupancy)} note="Live count" className={TONE.success} />
            {/* Green: live. Orange: requests to review. White: plans ending (owner rule). */}
            <StatTile to="/reception/registrations" label="To review" value={desk.data.pendingRegs === null ? '–' : String(desk.data.pendingRegs)} note="New members" className={TONE.accent} />
            <StatTile to="/reception/members" label="Ending soon" value={String(desk.data.ending.length)} note="Next 7 days" className={`col-span-2 lg:col-span-1 ${TONE.paper}`} />
          </div>
          {/* The desk's quick tools, in the same tiles as the owner's Overview. */}
          <section aria-label="Quick tools" className="tile-grid mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
            <QuickTile to="/reception/invitations?add=1" label="Add member" icon={UserPlus} note="Invite or sign up" tone={TONE.accent} />
            <QuickTile to="/reception/registrations" label="Registrations" icon={ClipboardText} note={desk.data.pendingRegs ? `${desk.data.pendingRegs} to review` : 'Nothing waiting'} tone={desk.data.pendingRegs ? TONE.sand : undefined} />
            <QuickTile to="/reception/members" label="Members" icon={Users} note="Find and renew" tone={TONE.success} />
            <QuickTile to="/reception/pay" label="Payments" icon={Wallet} note="Record a payment" tone={TONE.paper} />
          </section>
          {/* PC: who is inside and who is ending side by side. */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
          <div>
            <ListCard title="Inside now" empty={desk.data.inside.length === 0 ? 'Nobody is inside' : undefined}>
              {desk.data.inside.map((s) => (
                <CompactRow
                  key={s.id}
                  to={`/reception/members/${s.member_user_id}`}
                  avatar={<Avatar name={s.name} />}
                  title={s.name}
                  meta={`In since ${shortTime(s.check_in)}`}
                  value={<Amount value={formatDuration(s.check_in, new Date().toISOString())} />}
                />
              ))}
            </ListCard>
          </div>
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
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [today] = useState(todayIst)
  const query = useDeferredValue(text.trim())
  const search = useMemberSearch(query)
  const fingerIds = useFingerprintIds()

  const week = addDays(today, 7)
  const matches = (m: NonNullable<typeof search.data>[number], f: Filter) =>
    f === 'all' ? true
    : f === 'ending' ? m.sub_status === 'ACTIVE' && !!m.sub_end && m.sub_end <= week
    : f === 'expired' ? m.sub_status === 'EXPIRED'
    : f === 'noplan' ? !m.sub_status
    : m.inside
  const all = search.data ?? []
  const count = (f: Filter) => all.filter((m) => matches(m, f)).length
  const extra = sort !== 'name' ? 1 : 0

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Members</h1>
        <Link to="/reception/invitations" aria-label="New member" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={22} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <SearchField value={text} onChange={setText} label="Search members" placeholder="Search name, email or phone" className="mb-3" />
      <div className="mb-3 flex items-stretch gap-2">
        <div className="min-w-0 flex-1">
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
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full border border-[var(--border-strong)] px-4 text-sm font-medium lg:hidden">
          <SlidersHorizontal size={18} aria-hidden="true" />Filters{extra > 0 && <span className="grid size-5 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">{extra}</span>}
        </button>
      </div>
      <div className={`${filtersOpen ? 'grid' : 'hidden'} mb-4 grid-cols-1 gap-y-2 rounded-[var(--radius-lg)] border bg-card p-4 sm:grid-cols-2 sm:gap-x-5 lg:flex lg:flex-wrap lg:border-0 lg:bg-transparent lg:p-0`}>
        <Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />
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
    </>
  )
}

/** One member for the front desk: sell or renew, freeze, cancel, payments and refunds. */
export function ReceptionMemberPage() {
  const { id } = useParams()
  const directory = useMemberDirectory()
  const me = directory.data?.find((m) => m.user_id === id)
  const [tab, setTab] = useState<'profile' | 'money'>('profile')
  return (
    <>
      <h1 className="text-4xl font-black">{me?.full_name ?? me?.email ?? 'Member'}</h1>
      <p className="mb-4 mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {me && <RowTag>{classLabel(me)}</RowTag>}
        {me?.email}
      </p>
      {me && <div className="mb-4"><ContactButtons phone={me.phone} /></div>}
      {/* The member at a glance (same tiles as the owner's page), then one topic at a time. */}
      {me && <ProfileFacts member={me} onOpen={(t) => setTab(t === 'money' ? 'money' : 'profile')} />}
      <div className="mb-4"><FilterTabs label="Member sections" value={tab} onChange={setTab} tabs={[{ id: 'profile', label: 'Profile' }, { id: 'money', label: 'Money' }]} /></div>
      {tab === 'profile' && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
          <div>{me && <MemberDetailsPanel memberId={me.user_id} details={{ fullName: me.full_name, phone: me.phone, dob: me.date_of_birth, avatarPath: me.avatar_path }} />}</div>
          <div>{id && <MembershipPanel memberId={id} />}{id && <TrainerPanel memberId={id} />}</div>
        </div>
      )}
      {tab === 'money' && id && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
          <div><InvoicesPanel memberId={id} printBase="/reception/invoices" /></div>
          <div><PaymentsPanel memberId={id} canVerify={false} /></div>
        </div>
      )}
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
  const refunded = (q.data ?? []).reduce((s, r) => s + Number(r.refunded), 0)
  const payments = (q.data ?? []).reduce((s, r) => s + Number(r.payments), 0)
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Payments</h1>
      <div className="mb-3">
        <Dropdown label="Period" value={range} options={[...RANGES]} onChange={setRange} />
      </div>
      <StatStrip loading={q.isPending} items={[
        { label: 'Collected, after refunds', value: q.data ? formatINR(total) : '–' },
        { label: 'Payments', value: q.data ? String(payments) : '–' },
        ...(refunded > 0 ? [{ label: 'Refunded', value: formatINR(refunded) }] : []),
      ]} />
      <QueryList query={q} emptyTitle="No payments in this period">
        {(rows) => (
          <ListCard title="By payment method">
            {rows.map((r) => (
              <CompactRow
                key={r.payment_method}
                avatar={<Avatar name={r.payment_method.replace('_', ' ')} />}
                title={methodLabel(r.payment_method)}
                meta={`${r.payments} ${r.payments === 1 ? 'payment' : 'payments'}${Number(r.refunded) > 0 ? ` · ${formatINR(Number(r.refunded))} refunded` : ''}`}
                value={<Amount value={formatINR(Number(r.net))} />}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
      <div className="mt-4">
        <ListCard title="Latest payments" empty={recent.data && recent.data.length === 0 ? 'No payments yet' : undefined}>
          {(recent.data ?? []).map((p) => (
            <CompactRow
              key={p.id}
              to={`/reception/members/${p.member_user_id}`}
              avatar={<Avatar name={p.name} />}
              title={p.name}
              tag={p.status === 'SUCCESS' ? undefined : <RowTag tone={p.status === 'PENDING' ? 'warn' : 'bad'}>{p.status === 'PENDING' ? 'Pending' : 'Failed'}</RowTag>}
              meta={`${shortDate(p.paid_at ?? p.created_at)} · ${methodLabel(p.payment_method)}`}
              value={<Amount value={formatINR(Number(p.amount))} />}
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
    // PC: a readable column, not rows and fields stretched across the whole screen.
    <div className="lg:max-w-2xl">
      <h1 className="text-4xl font-black">More</h1>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}</p>
      <h2 className="mb-2 text-lg font-extrabold">People and entry</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/reception/invitations" label="Invite links" Icon={QrCode} tone="--group-people" /></li>
      </ul>
      <h2 className="mb-2 text-lg font-extrabold">Money</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/reception/payments" label="Payments" Icon={CurrencyInr} tone="--group-money" /></li>
        <li><RowLink to="/reception/dues" label="Dues" Icon={ClockCountdown} tone="--group-money" /></li>
        <li><RowLink to="/reception/pay" label="My pay slip" Icon={Receipt} tone="--group-money" /></li>
      </ul>
      <h2 className="mb-2 text-lg font-extrabold">Messages</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/reception/messages" label="Send messages" Icon={ChatText} tone="--group-messages" /></li>
        <li><RowLink to="/reception/community" label="Community posts" Icon={Megaphone} tone="--group-messages" /></li>
      </ul>
      <ChangePasswordForm />
      <button onClick={signOut} className={`${primaryBtn} mt-6 inline-flex w-full items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </div>
  )
}
