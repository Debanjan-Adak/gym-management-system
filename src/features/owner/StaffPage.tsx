import { SearchBar, SearchField } from '@/components/shared/SearchField'
import { Barbell, CheckCircle, Wallet, FilePdf, Fingerprint, Warning, Clock, Check } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { CheckField, Field, primaryBtn } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, Avatar, CompactRow, ListCard, Pager, RowTag, rowActionBtn, usePaged } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatINR } from '@/lib/format'
import { isoWeekday, useClosedWeekdays } from '@/features/public/api'
import { useDirectory, useStaff, useTrainerStats } from './api'
import { todayIst } from './ist'
import { useEnqueueMember } from './devices-api'
import { DateNav } from '@/components/shared/DateNav'
import { TrainerClientsPanel } from './TrainersPage'
import { ContactButtons } from '@/features/staff/comms/ContactButtons'
import {
  monthLabel, monthOf, shiftMonth, useHasFingerprint, usePayroll, usePaySettings, useSavePay, useSaveWeek, useSetOverride,
  scansByDay, useAllShifts, useShifts, useStaffDays, useStaffScans, type PayrollRow, type StaffDay, type StaffScan,
} from './staff-api'
import { Spinner } from '@/components/ui/spinner'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const roleName = (r: string) => r.charAt(0) + r.slice(1).toLowerCase()
export const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`)
export const clock = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '–'
export const clockOf = (t: string | null) => {
  if (!t) return '–'
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`
}

/** Previous/next month arrows and the month in a pill, at the right of its row; never past this month. */
export function MonthSwitch({ month, onChange, className }: { month: string; onChange: (m: string) => void; className?: string }) {
  const current = monthOf()
  return <DateNav unit="month" label={monthLabel(month)} onPrev={() => onChange(shiftMonth(month, -1))} onNext={() => onChange(shiftMonth(month, 1))} canNext={month < current} className={className} />
}

function useMonthParam() {
  const [params, setParams] = useSearchParams()
  const m = params.get('month')
  const month = m && /^\d{4}-\d{2}-01$/.test(m) ? m : monthOf()
  const setMonth = (v: string) => setParams((p) => { p.set('month', v); return p }, { replace: true })
  return [month, setMonth] as const
}

/** "3 late · 1 absent" for a payroll row, or null when nothing went wrong. */
function issues(p: PayrollRow) {
  const parts = [
    p.late_days && `${p.late_days} late`,
    p.early_days && `${p.early_days} left early`,
    p.short_days && `${p.short_days} short`,
    p.absent_days && `${p.absent_days} absent`,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

/** Who has come in today: first scan time and a tick, or "Not in yet". Like the reference's staff attendance card, on real scans. */
function StaffToday({ people, names, phones }: { people: { user_id: string; roles: string[] }[]; names: Map<string, string>; phones: Map<string, string | null> }) {
  const today = todayIst()
  const scans = useStaffScans(people.map((x) => x.user_id), `${today.slice(0, 7)}-01`)
  const first = new Map<string, StaffScan>()
  for (const g of scansByDay(scans.data ?? [])) {
    if (g.date === today) first.set(g.user_id, g.scans.reduce((a, b) => (a.check_in <= b.check_in ? a : b)))
  }
  const here = people.filter((x) => first.has(x.user_id)).length
  return (
    <div className="mb-4">
      <QueryList query={scans} emptyTitle="No staff scans yet">
        {() => (
          <ListCard title="Staff today" subtitle={`${here} of ${people.length} in`} pageSize={0}>
            {people.map((x) => {
              const f = first.get(x.user_id)
              const name = names.get(x.user_id) ?? 'Staff'
              return (
                <CompactRow
                  key={x.user_id}
                  to={`/owner/team/${x.user_id}`}
                  avatar={<Avatar name={name} />}
                  title={name}
                  phone={phones.get(x.user_id) ?? null}
                  meta={x.roles.map(roleName).join(', ')}
                  value={f ? (
                    <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold tabular-nums">
                      {clock(f.check_in)}
                      <CheckCircle size={24} weight="fill" className="text-[var(--success)]" aria-label="In" />
                    </span>
                  ) : <span className="whitespace-nowrap text-sm text-[var(--text-faint)]">Not in yet</span>}
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
    </div>
  )
}

/** Every staff day in the month: who, when they came in and went out, how long, and how it ended. A table on PC (like the
 *  reference's attendance screen), the usual rows on phones. Newest day first. */
function StaffAttendance({ people, names, phones, month }: { people: { user_id: string; roles: string[] }[]; names: Map<string, string>; phones: Map<string, string | null>; month: string }) {
  const scans = useStaffScans(people.map((x) => x.user_id), month)
  const roles = new Map(people.map((x) => [x.user_id, x.roles.map(roleName).join(', ')]))
  const days = scansByDay(scans.data ?? []).map((g) => {
    const ins = g.scans.map((x) => x.check_in).sort()
    const open = g.scans.some((x) => !x.check_out)
    const outs = g.scans.flatMap((x) => (x.check_out ? [x.check_out] : [])).sort()
    const auto = g.scans.some((x) => x.status === 'MANUALLY_CLOSED')
    return { ...g, first: ins[0], last: open ? null : outs[outs.length - 1] ?? null, mins: minutesIn(g.scans), open, auto }
  })
  const paged = usePaged(days)
  const cols = 'grid grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem] items-center gap-4'
  const label = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
  const status = (d: (typeof days)[number]) => (d.open ? <RowTag tone="good">Inside</RowTag> : d.auto ? <RowTag tone="warn">Auto-closed</RowTag> : <RowTag tone="good">Present</RowTag>)
  return (
    <QueryList query={scans} emptyTitle="No staff scans this month" emptyHint="Ins and outs appear here once staff use the fingerprint reader.">
      {() => (
        <>
          <div className="hidden rounded-[var(--radius-lg)] border bg-card px-6 lg:block">
            <div role="row" className={`${cols} border-b border-dashed border-border py-4 text-sm font-semibold text-muted-foreground`}>
              <span>Staff</span><span>Role</span><span>Date</span><span>Check-in</span><span>Check-out</span><span>Status</span>
            </div>
            <ul className="divide-y divide-dashed divide-border">
              {paged.rows.map((d) => (
                <li key={`${d.date}-${d.user_id}`} className={`${cols} cv-auto py-3 text-base tabular-nums`}>
                  <span className="flex min-w-0 items-center gap-3"><Avatar name={names.get(d.user_id)} /><span className="min-w-0 truncate font-bold">{names.get(d.user_id) ?? 'Staff'}</span></span>
                  <span className="truncate text-[var(--text-muted)]">{roles.get(d.user_id)}</span>
                  <span>{label(d.date)}</span>
                  <span>{clock(d.first)}</span>
                  <span className="text-[var(--text-muted)]">{d.last ? `${clock(d.last)}${d.mins ? ` · ${hm(d.mins)}` : ''}` : '–'}</span>
                  <span>{status(d)}</span>
                </li>
              ))}
            </ul>
            <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
          </div>
          <ListCard className="lg:hidden">
            {days.map((d) => (
              <CompactRow
                key={`${d.date}-${d.user_id}`}
                to={`/owner/team/${d.user_id}`}
                avatar={<Avatar name={names.get(d.user_id)} />}
                title={names.get(d.user_id) ?? 'Staff'}
                phone={phones.get(d.user_id) ?? null}
                tag={status(d)}
                meta={`${label(d.date)} · ${clock(d.first)} to ${d.last ? clock(d.last) : 'now'}${d.mins ? ` · ${hm(d.mins)}` : ''}`}
              />
            ))}
          </ListCard>
        </>
      )}
    </QueryList>
  )
}

const ROSTER_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** "Morning" before noon, "Evening" from 3pm, "Day" between: the way a roster reads at a glance. */
const shiftName = (start: string) => { const h = Number(start.slice(0, 2)); return h < 12 ? 'Morning' : h >= 15 ? 'Evening' : 'Day' }

/** The week's shifts for everyone, one row per person and one pill per day (Off when they have no shift that day). */
function ShiftRoster({ people, names }: { people: { user_id: string }[]; names: Map<string, string> }) {
  const shifts = useAllShifts(people.map((x) => x.user_id))
  const by = new Map((shifts.data ?? []).map((s) => [`${s.user_id}|${s.weekday}`, s]))
  const today = isoWeekday(todayIst())
  return (
    <section aria-label="Shift roster" className="mb-4 overflow-hidden rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6">
      <h2 className="pb-3 pt-4 text-lg font-extrabold lg:pt-5">Shift roster</h2>
      <div className="overflow-x-auto pb-4">
        <table className="w-full min-w-[34rem] border-separate border-spacing-y-1.5 text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col" className="w-32 pb-1 font-semibold">Staff</th>
              {ROSTER_DAYS.map((d, i) => <th key={d} scope="col" className={`pb-1 text-center font-semibold ${i + 1 === today ? 'text-foreground' : ''}`}>{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {people.map((x) => (
              <tr key={x.user_id}>
                <th scope="row" className="max-w-32 truncate pr-2 text-left font-semibold">{names.get(x.user_id) ?? 'Staff'}</th>
                {ROSTER_DAYS.map((d, i) => {
                  const sh = by.get(`${x.user_id}|${i + 1}`)
                  return (
                    <td key={d} className="px-0.5 text-center">
                      <span className={`inline-block w-full rounded-full border px-2 py-1 text-xs font-semibold ${sh ? 'border-[var(--success)] text-[var(--success)]' : 'border-transparent bg-secondary text-muted-foreground'}`}>
                        {sh ? shiftName(sh.start_time) : 'Off'}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Team dashboard: everyone's pay for the month after cuts, and what each trainer brings in. */
/** Team and pay. With `role`, the same page for one kind of staff (the Receptionists tab). */
export function TeamPage({ role }: { role?: 'RECEPTIONIST' } = {}) {
  const [month, setMonth] = useMonthParam()
  const staff = useStaff()
  const directory = useDirectory()
  const payroll = usePayroll(month)
  const trainerStats = useTrainerStats(30)
  const [q, setQ] = useState('')
  const [params, setParams] = useSearchParams()
  type TeamView = 'staff' | 'today' | 'shifts' | 'log'
  const raw = params.get('view')
  const view: TeamView = raw === 'today' || raw === 'shifts' || raw === 'log' ? raw : 'staff'
  const setView = (v: TeamView) => setParams((p) => { const n = new URLSearchParams(p); if (v === 'staff') n.delete('view'); else n.set('view', v); return n }, { replace: true })

  const people = useMemo(() => {
    const byId = new Map<string, { user_id: string; roles: string[]; suspended: boolean }>()
    for (const r of staff.data ?? []) {
      if (r.role === 'OWNER') continue
      const e = byId.get(r.user_id) ?? { user_id: r.user_id, roles: [], suspended: false }
      e.roles.push(r.role)
      e.suspended ||= r.status === 'SUSPENDED'
      byId.set(r.user_id, e)
    }
    return [...byId.values()].filter((x) => !role || x.roles.includes(role))
  }, [staff.data, role])
  const needle = q.trim().toLowerCase()
  const found = needle ? people.filter((x) => { const d = directory.data?.get(x.user_id); return `${d?.full_name ?? ''} ${d?.email ?? ''}`.toLowerCase().includes(needle) }) : people
  const pay = new Map((payroll.data ?? []).map((p) => [p.user_id, p]))
  const stats = new Map((trainerStats.data ?? []).map((t) => [t.trainer_user_id, t]))
  const shown = new Set(people.map((x) => x.user_id))
  const sum = (f: (p: PayrollRow) => number) => (payroll.data ?? []).filter((p) => shown.has(p.user_id)).reduce((s, p) => s + f(p), 0)
  const brought = (trainerStats.data ?? []).reduce((s, t) => s + Number(t.membership_revenue) + Number(t.pt_fee_monthly), 0)

  const names = new Map(people.map((x) => { const d = directory.data?.get(x.user_id); return [x.user_id, d?.full_name ?? d?.email ?? 'Staff'] as const }))
  const phones = new Map(people.map((x) => [x.user_id, directory.data?.get(x.user_id)?.phone ?? null] as const))
  const toPay = sum((p) => Number(p.net_pay))
  const noPay = people.filter((x) => !pay.get(x.user_id)?.has_settings).length
  const monthName = monthLabel(month)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-4xl font-black">{role ? 'Receptionists' : 'Team'}</h1>
        <MonthSwitch month={month} onChange={setMonth} />
      </div>

      {/* The reference's "Payroll ready" card: what to pay this month first, its parts beside it. */}
      <section aria-label={`Payroll for ${monthName}`} className="mb-4 grid gap-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-center lg:p-5">
        <div className="flex items-center gap-3">
          <span className={`grid size-14 shrink-0 place-items-center rounded-full text-black ${noPay === 0 && people.length > 0 ? 'bg-[var(--success)]' : 'bg-[var(--occ-mid-bg)]'}`}>
            {noPay === 0 && people.length > 0 ? <CheckCircle size={32} weight="fill" aria-hidden="true" /> : <Warning size={30} weight="fill" aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--text-muted)]">{noPay === 0 && people.length > 0 ? 'Payroll ready' : `${noPay} to set up`} · {monthName}</p>
            <p className="text-3xl font-black tabular-nums leading-tight lg:text-4xl">{payroll.isPending ? '–' : formatINR(toPay)}</p>
            <p className="text-sm font-medium text-[var(--text-muted)]">{people.length} {people.length === 1 ? 'person' : 'people'} to pay</p>
          </div>
        </div>
        <dl className={`grid grid-cols-2 gap-3 ${role ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          {[
            { k: 'Salaries', v: formatINR(sum((p) => Number(p.monthly_salary))), Icon: Wallet },
            { k: 'Cut for lateness', v: formatINR(sum((p) => Number(p.total_cut))), Icon: Clock },
            ...(role ? [] : [{ k: 'Trainers brought in, 30 days', v: formatINR(brought), Icon: Barbell }]),
          ].map(({ k, v, Icon }, i) => (
            <div key={k} className={`flex min-w-0 items-center gap-3 rounded-[var(--radius-md)] bg-secondary p-3 ${i === 2 ? 'col-span-2 sm:col-span-1' : ''}`}>
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--success)] text-black"><Icon size={18} weight="fill" aria-hidden="true" /></span>
              <div className="min-w-0">
                <dt className="truncate text-xs font-bold text-[var(--text-muted)]">{k}</dt>
                <dd className="truncate font-extrabold tabular-nums">{v}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <div className="mb-4 max-w-full overflow-x-auto">
        <FilterTabs label="Team views" value={view} onChange={setView} tabs={[
          { id: 'staff', label: 'Staff', count: people.length },
          { id: 'today', label: 'Today' },
          { id: 'shifts', label: 'Shifts' },
          { id: 'log', label: 'Attendance' },
        ]} />
      </div>

      {view === 'today' && (people.length > 0 ? <StaffToday phones={phones} people={people} names={names} /> : <p className="text-sm text-muted-foreground">Nobody to show yet</p>)}
      {view === 'shifts' && (people.length > 0 ? <ShiftRoster people={people} names={names} /> : <p className="text-sm text-muted-foreground">Nobody to show yet</p>)}
      {view === 'log' && (people.length > 0 ? <StaffAttendance month={month} people={people} names={names} phones={phones} /> : <p className="text-sm text-muted-foreground">Nobody to show yet</p>)}
      {view === 'staff' && (
        <>
          <SearchBar count={found.length} noun={role ? ['receptionist', 'receptionists'] : ['person', 'people']}>
            <SearchField value={q} onChange={setQ} label={role ? 'Search receptionists' : 'Search the team'} className="w-full" />
          </SearchBar>
          <QueryList query={staff} emptyTitle={role ? 'No receptionists' : 'No staff accounts'}>
            {() => (
              <ListCard empty={found.length ? undefined : 'Nobody matches'}>
                {found.map((s) => {
                  const p = directory.data?.get(s.user_id)
                  const row = pay.get(s.user_id)
                  const t = stats.get(s.user_id)
                  const name = p?.full_name ?? p?.email ?? 'Staff'
                  return (
                    <CompactRow
                      key={s.user_id}
                      to={`/owner/team/${s.user_id}?month=${month}`}
                      avatar={<Avatar name={name} />}
                      title={name}
                      phone={p?.phone ?? null}
                      tag={<RowTag tone={s.suspended ? 'warn' : 'info'}>{s.roles.map(roleName).join(', ')}{s.suspended ? ' · suspended' : ''}</RowTag>}
                      meta={
                        !row ? 'Set their shift and pay' :
                        [issues(row) ?? 'No late days', Number(row.total_cut) > 0 && `${formatINR(Number(row.total_cut))} cut`,
                         t && `brought in ${formatINR(Number(t.membership_revenue) + Number(t.pt_fee_monthly))}`].filter(Boolean).join(' · ')
                      }
                      value={row ? <Amount value={formatINR(Number(row.net_pay))} /> : undefined}
                    />
                  )
                })}
              </ListCard>
            )}
          </QueryList>
        </>
      )}
    </>
  )
}

// ---- One person --------------------------------------------------------------------------------------------------

export function ReceptionistsPage() {
  return <TeamPage role="RECEPTIONIST" />
}

export const STATE: Record<string, { label: (d: StaffDay) => string; tone: 'good' | 'warn' | 'neutral' }> = {
  DONE: { label: (d) => (d.bad_day ? 'Counted against' : 'On time'), tone: 'good' },
  INSIDE: { label: () => 'At work now', tone: 'good' },
  NO_EXIT: { label: () => 'No exit scan', tone: 'warn' },
  ABSENT: { label: () => 'Absent', tone: 'warn' },
  EXCUSED: { label: () => 'Excused', tone: 'neutral' },
  OFF: { label: () => 'Day off', tone: 'neutral' },
  UPCOMING: { label: () => 'Not yet', tone: 'neutral' },
}

export function dayProblems(d: StaffDay) {
  return [
    d.is_late && `late ${hm(d.late_minutes)}`,
    d.is_early && `left ${hm(d.early_minutes)} early`,
    d.is_short && `${hm(d.short_minutes)} short`,
  ].filter(Boolean).join(', ')
}

/** Correct a day: paid leave, or the real in and out times (e.g. a missed scan). */
function DaySheet({ userId, day, onClose }: { userId: string; day: StaffDay; onClose: () => void }) {
  const save = useSetOverride(userId)
  const toTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '')
  const [kind, setKind] = useState<'EXCUSED' | 'TIMES'>(day.override_kind === 'EXCUSED' ? 'EXCUSED' : 'TIMES')
  const [inT, setIn] = useState(toTime(day.first_in) || (day.shift_start?.slice(0, 5) ?? ''))
  const [outT, setOut] = useState(toTime(day.last_out) || (day.shift_end?.slice(0, 5) ?? ''))
  const [note, setNote] = useState(day.override_note ?? '')
  const at = (t: string) => new Date(`${day.work_date}T${t}:00+05:30`).toISOString()
  const bad = kind === 'TIMES' && (!inT || !outT || outT <= inT)
  const title = new Date(`${day.work_date}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
  const chip = 'min-h-11 flex-1 rounded-full border px-4 text-sm font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          {day.override_kind && (
            <button type="button" disabled={save.isPending} onClick={() => save.mutate({ work_date: day.work_date, kind: null }, { onSuccess: onClose })} className="mr-auto h-12 rounded-full px-4 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10">
              Remove correction
            </button>
          )}
          <button type="button" disabled={bad || save.isPending} onClick={() => save.mutate({ work_date: day.work_date, kind, check_in: kind === 'TIMES' ? at(inT) : null, check_out: kind === 'TIMES' ? at(outT) : null, note }, { onSuccess: onClose })} className={primaryBtn}>
            {save.isPending ? <><Spinner />Saving…</> : 'Save'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm text-muted-foreground">
          Shift {clockOf(day.shift_start)} to {clockOf(day.shift_end)}. Scanned {clock(day.first_in)} to {clock(day.last_out)}.
        </p>
        <div role="radiogroup" aria-label="Correction" className="flex gap-2">
          <button type="button" role="radio" aria-checked={kind === 'TIMES'} onClick={() => setKind('TIMES')} className={chip}>Set the times</button>
          <button type="button" role="radio" aria-checked={kind === 'EXCUSED'} onClick={() => setKind('EXCUSED')} className={chip}>Excuse (paid leave)</button>
        </div>
        {kind === 'TIMES' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Came in" type="time" value={inT} onChange={(e) => setIn(e.target.value)} />
            <Field label="Left" type="time" value={outT} onChange={(e) => setOut(e.target.value)} error={inT && outT && outT <= inT ? 'After the in time' : undefined} />
          </div>
        )}
        <Field label="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Doctor’s appointment" />
        {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn’t save. Try again.</p>}
      </div>
    </Sheet>
  )
}

/** Each in and out of one day: "6:02 am to 2:05 pm", "3:10 pm to …". */
function ScanPairs({ scans }: { scans: StaffScan[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Ins and outs">
      {scans.map((x) => (
        <li key={x.check_in} className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium tabular-nums">
          In {clock(x.check_in)} · {x.check_out ? `out ${clock(x.check_out)}` : x.status === 'MANUALLY_CLOSED' ? 'auto-closed' : 'still in'}
        </li>
      ))}
    </ul>
  )
}

const minutesIn = (scans: StaffScan[]) =>
  Math.round(scans.reduce((t, x) => t + (x.check_out ? Date.parse(x.check_out) - Date.parse(x.check_in) : 0), 0) / 60_000)

/** Every day someone scanned in, newest first, 10 days a page. names: show whose row it is (the team-wide list). */
export function ScansList({ userIds, month, names }: { userIds: string[]; month: string; names?: Map<string, string> }) {
  const scans = useStaffScans(userIds, month)
  return (
    <QueryList query={scans} emptyTitle="No scans this month" emptyHint="Ins and outs appear here once staff use the fingerprint reader.">
      {(rows) => (
        <ListCard title={names ? 'Ins and outs' : undefined}>
          {scansByDay(rows).map((g) => {
            const label = new Date(`${g.date}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
            const mins = minutesIn(g.scans)
            return (
              <CompactRow
                key={`${g.date}-${g.user_id}`}
                title={names ? `${names.get(g.user_id) ?? 'Staff'}` : label}
                meta={names ? label : undefined}
                value={mins ? <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{hm(mins)}</span> : undefined}
                below={<ScanPairs scans={g.scans} />}
              />
            )
          })}
        </ListCard>
      )}
    </QueryList>
  )
}

// How a day reads on the month calendar. Colour is never alone: every cell's name says its state, and the legend counts them.
type Kind = 'ok' | 'issue' | 'absent' | 'leave' | 'off' | 'later'
const KIND: Record<Kind, { label: string; cell: string; dot: string }> = {
  ok: { label: 'On time', cell: 'bg-accent text-accent-foreground', dot: 'bg-accent' },
  // Late or short: a plain cell with a red warning mark, so it reads apart from the orange on-time days.
  issue: { label: 'Late or short', cell: 'bg-secondary ring-1 ring-inset ring-[var(--danger)]', dot: 'bg-secondary ring-1 ring-[var(--danger)]' },
  absent: { label: 'Absent', cell: 'bg-[color-mix(in_oklab,var(--danger)_30%,transparent)]', dot: 'bg-[var(--danger)]' },
  leave: { label: 'Paid leave', cell: 'bg-[color-mix(in_oklab,var(--info)_24%,transparent)]', dot: 'bg-[var(--info)]' },
  off: { label: 'Day off', cell: 'text-[var(--text-faint)]', dot: 'bg-[var(--surface-2)] ring-1 ring-[var(--border)]' },
  later: { label: 'Still to come', cell: 'text-[var(--text-faint)] border border-dashed border-[var(--border)]', dot: 'border border-dashed border-[var(--border-strong)]' },
}
const kindOf = (d: StaffDay): Kind =>
  d.state === 'ABSENT' ? 'absent' : d.state === 'EXCUSED' ? 'leave' : d.state === 'OFF' ? 'off' : d.state === 'UPCOMING' ? 'later'
  : d.bad_day || d.state === 'NO_EXIT' ? 'issue' : 'ok'
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const dayMeta = (d: StaffDay) => {
  const problems = dayProblems(d)
  const times = d.first_in
    ? `${clock(d.first_in)} to ${d.last_out ? clock(d.last_out) : '…'}${d.worked_minutes ? ` · ${hm(d.worked_minutes)}` : ''}${problems ? ` · ${problems}` : ''}`
    : d.scheduled ? `Shift ${clockOf(d.shift_start)} to ${clockOf(d.shift_end)}` : undefined
  return [times, d.override_kind && (d.override_kind === 'EXCUSED' ? 'excused by you' : 'times set by you'), d.override_note].filter(Boolean).join(' · ') || undefined
}

/** The month at a glance: a calendar coloured by how each day went, the chosen day's times underneath, then only
 *  the days with a problem. Days off and days still to come are never listed. */
function DaysTab({ userId, month }: { userId: string; month: string }) {
  const days = useStaffDays(userId, month)
  const scans = useStaffScans([userId], month)
  const [open, setOpen] = useState<StaffDay | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const byDate = new Map(scansByDay(scans.data ?? []).map((g) => [g.date, g.scans]))
  // No pay rules yet: nothing is judged, but the ins and outs are still worth seeing.
  if (days.isSuccess && days.data.length === 0) return <ScansList userIds={[userId]} month={month} />

  return (
    <>
      <QueryList query={days} emptyTitle="No days counted yet" emptyHint="Days are counted once their pay rules are saved, from the “Count from” date.">
        {(rows) => {
          const byDay = new Map(rows.map((d) => [d.work_date, d]))
          const first = new Date(`${month.slice(0, 7)}-01T00:00:00Z`)
          const lead = (first.getUTCDay() + 6) % 7 // Monday first
          const total = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
          const iso = (n: number) => `${month.slice(0, 7)}-${String(n).padStart(2, '0')}`
          const counts = new Map<Kind, number>()
          for (const d of rows) counts.set(kindOf(d), (counts.get(kindOf(d)) ?? 0) + 1)
          const live = [...rows].reverse().find((d) => d.state !== 'UPCOMING' && d.state !== 'OFF')
          const sel = byDay.get(picked ?? '') ?? live
          const problems = [...rows].reverse().filter((d) => ['issue', 'absent'].includes(kindOf(d)))
          const editable = (d: StaffDay) => d.state !== 'OFF' && d.state !== 'UPCOMING'
          const correct = (d: StaffDay) => (
            <button type="button" onClick={() => setOpen(d)} aria-label={`Correct ${dayLabel(d.work_date)}`} className="-my-2 min-h-11 rounded-full px-3 text-sm font-semibold underline underline-offset-4 hover:bg-foreground/10">Correct</button>
          )
          return (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_23rem]">
              <section aria-label="Month calendar" className="flex flex-col rounded-[var(--radius-lg)] border bg-card p-3">
                <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted-foreground" aria-hidden="true">
                  {WEEKDAYS.map((w) => <span key={w} className="pb-1"><span className="sm:hidden">{w.slice(0, 1)}</span><span className="hidden sm:inline">{w.slice(0, 3)}</span></span>)}
                </div>
                <div className="grid flex-1 auto-rows-[minmax(2.25rem,1fr)] grid-cols-7 gap-1">
                  {Array.from({ length: lead }, (_, k) => <span key={`b${k}`} />)}
                  {Array.from({ length: total }, (_, k) => {
                    const date = iso(k + 1)
                    const d = byDay.get(date)
                    if (!d) return <span key={date} className="grid h-full w-full min-w-0 place-items-center rounded-xl text-sm tabular-nums text-[var(--text-faint)] opacity-50">{k + 1}</span>
                    const kind = KIND[kindOf(d)]
                    const on = sel?.work_date === date
                    return (
                      <button
                        key={date}
                        type="button"
                        onClick={() => setPicked(date)}
                        aria-pressed={on}
                        aria-label={`${dayLabel(date)}: ${kind.label}${d.state === 'INSIDE' ? ', at work now' : ''}`}
                        className={`relative grid h-full min-h-9 w-full min-w-0 place-items-center rounded-lg text-sm font-bold tabular-nums transition-colors hover:brightness-110 ${kind.cell} ${on ? 'outline outline-2 outline-offset-2 outline-foreground' : ''}`}
                      >
                        <span className="inline-flex items-center gap-0.5 sm:gap-1">
                          {k + 1}
                          {kindOf(d) === 'issue' && <Warning size={20} weight="bold" aria-hidden="true" className="size-3.5 shrink-0 text-[var(--danger)] sm:size-5" />}
                        </span>
                        {d.override_kind && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-foreground" />}
                      </button>
                    )
                  })}
                </div>
                <ul aria-label="Days by kind" className="mt-auto flex pt-3 flex-wrap gap-x-3 gap-y-1 text-xs">
                  {(Object.keys(KIND) as Kind[]).filter((k) => counts.get(k)).map((k) => (
                    <li key={k} className="inline-flex items-center gap-2">
                      {k === 'issue' ? <Warning size={16} weight="bold" aria-hidden="true" className="text-[var(--danger)]" /> : <span aria-hidden="true" className={`size-3 rounded-[4px] ${KIND[k].dot}`} />}
                      {KIND[k].label}<span className="font-semibold tabular-nums">{counts.get(k)}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="grid min-w-0 gap-3 md:grid-cols-2 lg:flex lg:flex-col">
              {sel && (
                <ListCard title={dayLabel(sel.work_date)}>
                  <CompactRow
                    title={KIND[kindOf(sel)].label}
                    tag={(STATE[sel.state] ?? STATE.OFF).label(sel) === KIND[kindOf(sel)].label ? undefined : <RowTag tone={(STATE[sel.state] ?? STATE.OFF).tone}>{(STATE[sel.state] ?? STATE.OFF).label(sel)}</RowTag>}
                    meta={dayMeta(sel)}
                    value={editable(sel) ? correct(sel) : undefined}
                    below={(byDate.get(sel.work_date)?.length ?? 0) > 1 ? <ScanPairs scans={byDate.get(sel.work_date)!} /> : undefined}
                  />
                </ListCard>
              )}

              <ListCard className="flex-1" title="Days with a problem" empty={problems.length === 0 ? 'No late, short or absent days this month' : undefined}>
                {problems.map((d) => (
                  <CompactRow
                    key={d.work_date}
                    title={dayLabel(d.work_date)}
                    // What went wrong first, then the times: on a phone the line is cut at the end, never the cause.
                    meta={[dayProblems(d) || (STATE[d.state] ?? STATE.OFF).label(d), d.first_in && `${clock(d.first_in)} to ${d.last_out ? clock(d.last_out) : '…'}`].filter(Boolean).join(' · ')}
                    value={correct(d)}
                  />
                ))}
              </ListCard>
              </div>
            </div>
          )
        }}
      </QueryList>
      {open && <DaySheet userId={userId} day={open} onClose={() => setOpen(null)} />}
    </>
  )
}

type DayForm = { on: boolean; start: string; end: string; hours: string }
const span = (a: string, b: string) => {
  const [ah, am] = a.split(':').map(Number)
  const [bh, bm] = b.split(':').map(Number)
  return bh * 60 + bm - (ah * 60 + am)
}

/** Hours shown without float noise: 7.5 -> "7.5", 8 -> "8". */
const hoursText = (min: number) => String(Math.round((min / 60) * 100) / 100)

function ShiftTab({ userId }: { userId: string }) {
  const shifts = useShifts(userId)
  const save = useSaveWeek(userId)
  const closedWeekly = useClosedWeekdays()
  const [week, setWeek] = useState<DayForm[] | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [perDayPick, setPerDay] = useState<boolean | null>(null)
  useEffect(() => {
    if (!shifts.data || week) return
    const w = WEEKDAYS.map((_, i) => {
      const s = shifts.data.find((x) => x.weekday === i + 1)
      return s
        ? { on: true, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5), hours: hoursText(s.required_minutes) }
        : { on: false, start: '06:00', end: '14:00', hours: '8' }
    })
    setWeek(w)
    setSaved(JSON.stringify(w))
  }, [shifts.data, week])

  if (shifts.isPending || !week) return <SkeletonCard className="h-96 rounded-[var(--radius-lg)]" />
  const set = (i: number, v: Partial<DayForm>) => { save.reset(); setWeek((w) => w!.map((d, j) => (j === i ? { ...d, ...v } : d))) }
  const isClosed = (i: number) => closedWeekly.has(i + 1)
  const errors = week.map((d, i) => {
    if (!d.on || isClosed(i)) return null
    if (!d.start || !d.end || span(d.start, d.end) <= 0) return 'Exit must be after entry'
    const h = Number(d.hours)
    if (d.hours.trim() === '' || !Number.isFinite(h) || h < 0 || h * 60 > span(d.start, d.end)) return 'Hours must fit inside the shift'
    return null
  })
  const dirty = JSON.stringify(week) !== saved
  const working = week.filter((d, i) => d.on && !isClosed(i))
  const weekMinutes = working.reduce((t, d) => t + (Number(d.hours) || 0) * 60, 0)
  const submit = () => {
    if (errors.some(Boolean)) return
    save.mutate(
      week.flatMap((d, i) => (d.on && !isClosed(i) ? [{ weekday: i + 1, start_time: d.start, end_time: d.end, required_minutes: Math.round(Number(d.hours) * 60) }] : [])),
      { onSuccess: () => setSaved(JSON.stringify(week)) },
    )
  }
  // The habit-tracker card: the week as seven circles (tap to put a day on shift; closed days are dashed and
  // locked), then the times. One set of times for every day unless "Different times each day" is ticked.
  const time = 'h-11 w-full min-w-0 rounded-full border border-[var(--border-strong)] bg-background px-4 text-base tabular-nums'
  const key = (d: DayForm) => `${d.start}|${d.end}|${d.hours}`
  const perDay = perDayPick ?? new Set(working.map(key)).size > 1
  const lead = working[0] ?? week[0]
  const setAll = (v: Partial<DayForm>) => { save.reset(); setWeek((w) => w!.map((d) => ({ ...d, ...v }))) }
  const timeInputs = (d: DayForm, name: string, apply: (v: Partial<DayForm>) => void) => (
    <>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted-foreground">Entry
        <input type="time" aria-label={`${name} entry`} className={time} value={d.start} onChange={(e) => apply({ start: e.target.value, hours: e.target.value && d.end ? hoursText(Math.max(0, span(e.target.value, d.end))) : d.hours })} />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted-foreground">Exit
        <input type="time" aria-label={`${name} exit`} className={time} value={d.end} onChange={(e) => apply({ end: e.target.value, hours: d.start && e.target.value ? hoursText(Math.max(0, span(d.start, e.target.value))) : d.hours })} />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted-foreground">Hours
        <input inputMode="decimal" aria-label={`${name} hours needed`} className={time} value={d.hours} onChange={(e) => apply({ hours: e.target.value })} />
      </label>
    </>
  )
  const firstError = errors.find(Boolean)
  return (
    // Bento: the week tile on the left, the times and Save beside it on PC (under it on phones), so nothing sits empty.
    <div className="grid gap-3 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:items-stretch">
    <section className="odl-habit-tracker" aria-labelledby="shift-title">
      <div className="odl-card h-full">
        <div className="odl-head">
          <div>
            <h3 id="shift-title">Weekly shift</h3>
            <p className="odl-sub">{working.length ? `${working.length} ${working.length === 1 ? 'day' : 'days'} a week` : 'No working days yet'}</p>
          </div>
          <div className="odl-today">
            <span aria-live="polite"><b className="odl-count">{hoursText(weekMinutes)} h</b> a week</span>
            <span className="odl-meter" aria-hidden="true"><span style={{ '--p': `${(working.length / 7) * 100}%` } as React.CSSProperties} /></span>
          </div>
        </div>
        <div className="odl-grid">
          <div className="odl-weekrow" aria-hidden="true">
            <ul className="odl-week">
              {WEEKDAYS.map((w) => <li key={w}><b>{w.slice(0, 1)}</b></li>)}
            </ul>
          </div>
          <ul className="odl-list">
            <li className={`odl-habit ${working.length ? '' : 'is-cold'}`}>
              <div className="odl-name">
                <span className="odl-icon" aria-hidden="true"><Clock size={20} /></span>
                <div>
                  <p className="odl-title">On shift</p>
                  <p className="odl-streak"><span>{working.length ? WEEKDAYS.filter((_, i) => week[i].on && !isClosed(i)).map((w) => w.slice(0, 3)).join(', ') : 'Tap the days'}</span></p>
                </div>
              </div>
              <div className="odl-days" role="group" aria-label="Days on shift">
                {week.map((d, i) => (
                  <button key={WEEKDAYS[i]} type="button" aria-pressed={d.on && !isClosed(i)} disabled={isClosed(i)}
                    aria-label={`${WEEKDAYS[i]}${isClosed(i) ? ', gym closed' : ''}`} onClick={() => set(i, { on: !d.on })}>
                    <span aria-hidden="true"><Check size={18} weight="bold" /></span>
                  </button>
                ))}
              </div>
            </li>
          </ul>
        </div>

      </div>
    </section>
    <section aria-label="Times" className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
        {working.length === 0 && <p className="text-sm text-muted-foreground">Tap the days they work to set their times.</p>}
        {working.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <p className="text-sm font-bold">Times</p>
              <CheckField label="Different times each day" checked={perDay} onChange={(e) => { setPerDay(e.target.checked); if (!e.target.checked) setAll({ start: lead.start, end: lead.end, hours: lead.hours }) }} />
            </div>
            {perDay ? (
              <ul className="flex flex-col gap-2">
                {week.map((d, i) => d.on && !isClosed(i) && (
                  <li key={WEEKDAYS[i]} className="grid grid-cols-[3rem_repeat(3,minmax(0,1fr))] items-end gap-2">
                    <span className="pb-3 text-sm font-bold">{WEEKDAYS[i].slice(0, 3)}</span>
                    {timeInputs(d, WEEKDAYS[i], (v) => set(i, v))}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="grid grid-cols-3 gap-2">{timeInputs(lead, 'Every day', setAll)}</div>
            )}
            {firstError && <p role="alert" className="text-sm text-[var(--danger)]">{firstError}</p>}
          </div>
        )}
        <div className="mt-auto"><SaveBar dirty={dirty} pending={save.isPending} ok={save.isSuccess} failed={save.isError} disabled={errors.some(Boolean)} onSave={submit} label="Save shift" /></div>
    </section>
    </div>
  )
}

/** Save row shared by Shift and Pay: says whether there is anything to save, and confirms when it is saved. */
function SaveBar({ dirty, pending, ok, failed, disabled, onSave, label }: { dirty: boolean; pending: boolean; ok: boolean; failed: boolean; disabled?: boolean; onSave: () => void; label: string }) {
  return (
    <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] -mx-4 mt-3 flex items-center justify-end gap-3 border-t bg-card px-4 py-3 lg:static lg:mx-0 lg:border-0 lg:px-0 lg:pb-0">
      <span aria-live="polite" className="mr-auto text-sm">
        {failed ? <span className="text-[var(--danger)]">Couldn’t save. Try again.</span>
          : pending ? null
          : dirty ? <span className="text-muted-foreground">Unsaved changes</span>
          : ok ? <span className="text-[var(--success)]">Saved</span> : null}
      </span>
      <button type="button" onClick={onSave} disabled={!dirty || pending || disabled} className={primaryBtn}>{pending ? <><Spinner />Saving…</> : label}</button>
    </div>
  )
}

const RULES = [
  { value: 'DAY_PCT', label: '% of that day’s pay' },
  { value: 'MONTH_PCT', label: '% of the monthly salary' },
  { value: 'FLAT_AFTER_N', label: 'Flat cut after N bad days' },
] as const

function PayTab({ userId }: { userId: string }) {
  const current = usePaySettings(userId)
  const save = useSavePay(userId)
  const shifts = useShifts(userId)
  const closedWeekly = useClosedWeekdays()
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  const [f, setF] = useState<Record<string, string | boolean> | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  useEffect(() => {
    if (current.isPending || f) return
    const c = current.data
    const init = {
      salary: c ? String(c.monthly_salary) : '', from: c?.counting_from ?? today, grace: String(c?.grace_minutes ?? 10),
      mode: c?.cut_mode ?? 'DAY_PCT', pct: String(c?.cut_percent ?? 10), n: String(c?.flat_after_count ?? 3),
      late: c?.count_late ?? true, early: c?.count_early ?? true, short: c?.count_short ?? true, absent: c?.count_absent ?? true,
      absentMode: c?.absent_mode ?? 'FULL_DAY',
    }
    setF(init)
    // A person with no pay rules yet has nothing saved, so the form starts as unsaved.
    setSaved(c ? JSON.stringify(init) : null)
  }, [current.isPending, current.data, f, today])
  if (!f) return <SkeletonCard className="h-96 rounded-[var(--radius-lg)]" />

  const set = (k: string, v: string | boolean) => { save.reset(); setF((p) => ({ ...p!, [k]: v })) }
  const dirty = JSON.stringify(f) !== saved
  const num = (k: string) => Number(f[k])
  const err = {
    salary: !(String(f.salary).trim() !== '' && num('salary') >= 0) ? 'Enter the monthly salary' : '',
    pct: !(num('pct') >= 0 && num('pct') <= 100 && String(f.pct).trim() !== '') ? '0 to 100' : '',
    grace: !(Number.isInteger(num('grace')) && num('grace') >= 0 && num('grace') <= 240) ? '0 to 240 minutes' : '',
    n: f.mode === 'FLAT_AFTER_N' && !(Number.isInteger(num('n')) && num('n') >= 0 && num('n') <= 31) ? '0 to 31' : '',
    from: !/^\d{4}-\d{2}-\d{2}$/.test(String(f.from)) ? 'Pick a date' : '',
  }
  const invalid = Object.values(err).some(Boolean)
  const chip = 'min-h-11 rounded-full border px-4 text-sm font-semibold text-left aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'
  const submit = () => {
    if (invalid) return
    save.mutate({
      monthly_salary: num('salary'), counting_from: String(f.from), grace_minutes: num('grace'),
      cut_mode: String(f.mode), cut_percent: num('pct'), flat_after_count: num('n'),
      count_late: !!f.late, count_early: !!f.early, count_short: !!f.short, count_absent: !!f.absent, absent_mode: String(f.absentMode),
    }, { onSuccess: () => setSaved(JSON.stringify(f)) })
  }

  // What these rules mean in rupees this month: shift days in the month (gym open), one day's pay, one bad day.
  const monthStart = today.slice(0, 8) + '01'
  const daysInMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate()
  const shiftDays = new Set((shifts.data ?? []).map((x) => x.weekday))
  const workDays = Array.from({ length: daysInMonth }, (_, i) => isoWeekday(`${monthStart.slice(0, 8)}${String(i + 1).padStart(2, '0')}`))
    .filter((w) => shiftDays.has(w) && !closedWeekly.has(w)).length
  const salary = num('salary') || 0
  const dayPay = workDays ? salary / workDays : 0
  const badDay = f.mode === 'DAY_PCT' ? dayPay * num('pct') / 100 : f.mode === 'MONTH_PCT' ? salary * num('pct') / 100 : 0
  const preview = !salary || invalid ? null
    : workDays === 0 ? 'Set their weekly shift to see what a day is worth.'
    : [
        `This month has ${workDays} shift days, so one day’s pay is ${formatINR(Math.round(dayPay))}.`,
        f.mode === 'FLAT_AFTER_N'
          ? `More than ${num('n')} bad ${num('n') === 1 ? 'day' : 'days'} cuts ${formatINR(Math.round(salary * num('pct') / 100))} once.`
          : `Each bad day cuts ${formatINR(Math.round(badDay))}.`,
        f.absent && f.absentMode === 'FULL_DAY' ? `An absent day cuts ${formatINR(Math.round(dayPay))}.` : '',
      ].filter(Boolean).join(' ')
  return (
    <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <h2 className="mb-4 text-lg font-extrabold">Pay and cuts</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        <Field label="Monthly salary (₹)" inputMode="decimal" value={String(f.salary)} onChange={(e) => set('salary', e.target.value)} error={err.salary || undefined} />
        <Field label="Count from" type="date" value={String(f.from)} onChange={(e) => set('from', e.target.value)} error={err.from || undefined} />
        <Field label="Grace minutes before it counts" inputMode="numeric" value={String(f.grace)} onChange={(e) => set('grace', e.target.value)} error={err.grace || undefined} />
      </div>

      <fieldset className="mt-6">
        <legend className="mb-1 text-sm text-muted-foreground">What makes a bad day</legend>
        <div className="grid sm:grid-cols-2">
          <CheckField label="Coming in late" checked={!!f.late} onChange={(e) => set('late', e.target.checked)} />
          <CheckField label="Leaving early" checked={!!f.early} onChange={(e) => set('early', e.target.checked)} />
          <CheckField label="Fewer hours than needed" checked={!!f.short} onChange={(e) => set('short', e.target.checked)} />
          <CheckField label="Not coming (absent)" checked={!!f.absent} onChange={(e) => set('absent', e.target.checked)} />
        </div>
      </fieldset>

      <div className="mt-6 flex flex-col gap-2">
        <p id="rule-l" className="text-sm text-muted-foreground">How a bad day is cut</p>
        <div role="radiogroup" aria-labelledby="rule-l" className="flex flex-wrap gap-2">
          {RULES.map((r) => (
            <button key={r.value} type="button" role="radio" aria-checked={f.mode === r.value} onClick={() => set('mode', r.value)} className={chip}>{r.label}</button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <Field label="Cut (%)" inputMode="decimal" value={String(f.pct)} onChange={(e) => set('pct', e.target.value)} error={err.pct || undefined} />
        {f.mode === 'FLAT_AFTER_N' && <Field label="Bad days allowed (N)" inputMode="numeric" value={String(f.n)} onChange={(e) => set('n', e.target.value)} error={err.n || undefined} />}
      </div>

      {f.absent && (
        <div className="mt-6 flex flex-col gap-2">
          <p id="abs-l" className="text-sm text-muted-foreground">An absent day</p>
          <div role="radiogroup" aria-labelledby="abs-l" className="flex flex-wrap gap-2">
            <button type="button" role="radio" aria-checked={f.absentMode === 'FULL_DAY'} onClick={() => set('absentMode', 'FULL_DAY')} className={chip}>Loses the whole day’s pay</button>
            <button type="button" role="radio" aria-checked={f.absentMode === 'CUT'} onClick={() => set('absentMode', 'CUT')} className={chip}>Counts as a bad day</button>
          </div>
        </div>
      )}

      {preview && <p className="mt-6 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3 text-sm">{preview}</p>}
      <SaveBar dirty={dirty} pending={save.isPending} ok={save.isSuccess} failed={save.isError} disabled={invalid} onSave={submit} label="Save pay" />
    </section>
  )
}


// ─── Pay slip: what to pay this month, from salary down through each cut ───

type Slip = Pick<PayrollRow, 'monthly_salary' | 'day_pay' | 'net_pay' | 'total_cut' | 'absent_days' | 'absent_cut' | 'bad_days' | 'bad_day_cut'
  | 'working_days' | 'days_present' | 'late_days' | 'early_days' | 'short_days' | 'excused_days'>

const slipDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

/** The month's pay as a short subtraction anyone can check: monthly salary, each cut with its cause (days × day
 *  pay), and the amount to pay. Day counts sit under it, and the PDF carries the same lines plus every day.
 *  Used on the owner's staff page and on the trainer's or receptionist's own pay slip. */
export function PaySlipCard({ slip, days, month, name }: { slip: Slip; days: StaffDay[]; month: string; name: string }) {
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'error'>('idle')
  const money = (n: number) => formatINR(Number(n))
  const lines: { label: string; note?: string; value: string; cut?: boolean }[] = [
    { label: 'Monthly salary', value: money(slip.monthly_salary) },
    ...(Number(slip.absent_cut) > 0 ? [{ label: 'Absent', note: `${slip.absent_days} ${slip.absent_days === 1 ? 'day' : 'days'} × ${money(slip.day_pay)}`, value: money(slip.absent_cut), cut: true }] : []),
    ...(Number(slip.bad_day_cut) > 0 ? [{ label: 'Late, left early or short', note: `${slip.bad_days} ${slip.bad_days === 1 ? 'day' : 'days'}`, value: money(slip.bad_day_cut), cut: true }] : []),
  ]
  const counts = [
    { label: 'Present', value: `${slip.days_present}/${slip.working_days}` },
    { label: 'Late', value: slip.late_days },
    { label: 'Left early', value: slip.early_days },
    { label: 'Short hours', value: slip.short_days },
    { label: 'Absent', value: slip.absent_days },
    { label: 'Paid leave', value: slip.excused_days },
  ]
  const shown = days.filter((d) => d.state !== 'OFF')

  const download = async () => {
    setPdf('busy')
    try {
      const { makePdf } = await import('@/lib/pdf')
      const { shareOrDownload } = await import('@/lib/share')
      const blob = await makePdf(`Pay slip · ${monthLabel(month)}`, name, [
        { kind: 'table', columns: ['', 'Amount'], rows: [
          ...lines.map((l) => [l.note ? `${l.label} (${l.note})` : l.label, l.cut ? `- ${l.value}` : l.value]),
          ['To pay', money(slip.net_pay)],
        ] },
        { kind: 'table', title: 'Days', columns: ['', 'Count'], rows: counts.map((c) => [c.label, c.value]) },
        { kind: 'table', title: 'Day by day', columns: ['Day', 'State', 'In – out', 'Notes'], rows: shown.map((d) => [
          slipDay(d.work_date), (STATE[d.state] ?? STATE.OFF).label(d),
          d.first_in ? `${clock(d.first_in)} – ${d.last_out ? clock(d.last_out) : '…'}` : d.scheduled ? `Shift ${clockOf(d.shift_start)} – ${clockOf(d.shift_end)}` : '',
          dayProblems(d),
        ]) },
      ])
      await shareOrDownload(blob, `pay-slip-${name.replace(/\s+/g, '-').toLowerCase() || 'staff'}-${month.slice(0, 7)}.pdf`, { title: 'Pay slip' })
      setPdf('idle')
    } catch {
      setPdf('error')
    }
  }

  // An invoice: head (who, which month, PDF), a ruled table of salary and cuts, the total row, then attendance.
  const cuts = Number(slip.total_cut)
  return (
    <section aria-labelledby="slip-title" className="mb-4 overflow-hidden rounded-[var(--radius-lg)] border bg-card">
      <header className="flex items-start justify-between gap-3 border-b p-4 lg:px-6">
        <div className="min-w-0">
          <h2 id="slip-title" className="text-lg font-extrabold">Pay slip · {monthLabel(month)}</h2>
          <p className="truncate text-sm text-muted-foreground">{name}</p>
        </div>
        <button type="button" onClick={() => void download()} disabled={pdf === 'busy'} className={rowActionBtn}>
          <FilePdf size={18} aria-hidden="true" />
          {pdf === 'busy' ? <><Spinner />Preparing…</> : 'PDF'}
        </button>
      </header>
      {pdf === 'error' && <p role="alert" className="px-4 pt-3 text-sm text-[var(--danger)] lg:px-6">Couldn’t make the PDF. Try again.</p>}

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs font-semibold text-muted-foreground">
            <th scope="col" className="px-4 pb-2 pt-4 font-semibold lg:px-6">Item</th>
            <th scope="col" className="px-4 pb-2 pt-4 text-right font-semibold lg:px-6">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.label} className="border-t">
              <th scope="row" className="px-4 py-3 text-left font-medium lg:px-6">
                {l.label}
                {l.note && <span className="block text-xs font-normal text-muted-foreground">{l.note}</span>}
              </th>
              <td className={`whitespace-nowrap px-4 py-3 text-right tabular-nums lg:px-6 ${l.cut ? 'text-[var(--danger)]' : ''}`}>{l.cut ? `− ${l.value}` : l.value}</td>
            </tr>
          ))}
          {cuts === 0 && (
            <tr className="border-t text-muted-foreground">
              <th scope="row" className="px-4 py-3 text-left font-normal lg:px-6">Cuts</th>
              <td className="px-4 py-3 text-right lg:px-6">None</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[var(--border-strong)] bg-secondary/60">
            <th scope="row" className="px-4 py-4 text-left text-base font-extrabold lg:px-6">To pay</th>
            <td className="whitespace-nowrap px-4 py-4 text-right text-2xl font-extrabold tabular-nums lg:px-6">{money(slip.net_pay)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="border-t p-4 lg:px-6">
        <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Attendance</h3>
        {slip.working_days === 0 ? (
          <p className="text-sm text-muted-foreground">No shift days this month, so attendance isn’t counted.</p>
        ) : (
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-[var(--border)] sm:grid-cols-6">
            {counts.map((c) => (
              <div key={c.label} className={`bg-card px-3 py-2 ${c.value === 0 ? 'text-muted-foreground' : ''}`}>
                <dt className="text-xs">{c.label}</dt>
                <dd className="text-base font-bold tabular-nums">{c.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  )
}

type Tab = 'days' | 'clients' | 'shift' | 'pay'

export function StaffDetailPage() {
  const { id = '' } = useParams()
  const [month, setMonth] = useMonthParam()
  const [params, setParams] = useSearchParams()
  const setTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p }, { replace: true })
  const directory = useDirectory()
  const staff = useStaff()
  const payroll = usePayroll(month)
  const trainerStats = useTrainerStats(30)
  const fp = useHasFingerprint(id)
  const days = useStaffDays(id, month)
  const enqueue = useEnqueueMember()
  const person = directory.data?.get(id)
  const roles = (staff.data ?? []).filter((r) => r.user_id === id).map((r) => r.role)
  const row = payroll.data?.find((p) => p.user_id === id)
  const t = trainerStats.data?.find((x) => x.trainer_user_id === id)
  // Trainers get a Clients tab (their figures, cut and clients); everyone has days, shift and pay settings.
  const tabs: { id: Tab; label: string }[] = [
    { id: 'days', label: 'Days' }, ...(t ? [{ id: 'clients' as const, label: 'Clients' }] : []),
    { id: 'shift', label: 'Weekly shift' }, { id: 'pay', label: 'Pay settings' },
  ]
  const tab: Tab = tabs.some((x) => x.id === params.get('tab')) ? (params.get('tab') as Tab) : 'days'

  return (
    <>
      {/* The shape every profile shares: ringed photo, name, role chips, Call and WhatsApp, then the month. */}
      <header className="mb-4 flex flex-col items-center gap-4 text-center lg:flex-row lg:text-left">
        <span className="shrink-0 rounded-full p-1 ring-2 ring-[var(--success)]">
          <Avatar big name={person?.full_name ?? person?.email ?? 'Staff'} />
        </span>
        <div className="min-w-0 lg:flex-1">
          <h1 className="max-w-full break-words text-2xl font-black leading-tight lg:text-4xl">{person?.full_name ?? person?.email ?? 'Staff'}</h1>
          {person?.full_name && person.email && <p className="mt-1 max-w-full text-sm font-medium text-[var(--text-muted)] [overflow-wrap:anywhere]">{person.email}</p>}
          <p className="mt-2 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            {roles.map((r) => <RowTag key={r} tone="info">{roleName(r)}</RowTag>)}
            {fp.data && <RowTag tone={fp.data.linked ? 'good' : 'warn'}>{fp.data.linked ? 'Fingerprint set' : 'No fingerprint'}</RowTag>}
          </p>
        </div>
        <div className="flex w-full flex-col items-center gap-3 lg:w-auto lg:items-end">
          {person?.phone && <ContactButtons phone={person.phone} sms={false} />}
          <MonthSwitch month={month} onChange={setMonth} className="justify-center lg:ml-0" />
        </div>
      </header>

      {/* Bento: the working area (tabs and their content) on the left, the pay slip beside it on PC so nothing hides below the fold. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start [&>*]:min-w-0">
        <div>
      {fp.data && !fp.data.linked && (
        <section className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] bg-tile-sand p-4 text-tile-sand-fg">
          <Fingerprint size={24} aria-hidden="true" />
          <p className="min-w-48 flex-1 text-sm font-semibold">
            {fp.data.queued ? 'Waiting at the reader: they put their finger on it to finish.' : 'No fingerprint yet, so their in and out times can’t be recorded.'}
          </p>
          {!fp.data.queued && (
            <button type="button" disabled={enqueue.isPending} onClick={() => enqueue.mutate(id)} className="h-11 rounded-full bg-foreground px-4 text-sm font-semibold text-background">
              {enqueue.isPending ? <><Spinner />Adding…</> : 'Add fingerprint'}
            </button>
          )}
          {enqueue.isError && <p role="alert" className="w-full text-sm">Couldn’t add: {enqueue.error.message}</p>}
        </section>
      )}

      <div className="sticky top-0 z-10 -mx-4 mb-4 bg-background px-4 py-2 lg:static lg:mx-0 lg:px-0">
        <FilterTabs label="Staff sections" tabs={tabs} value={tab} onChange={setTab} />
      </div>
      {tab === 'days' && <DaysTab userId={id} month={month} />}
      {tab === 'clients' && t && <div className="flex flex-col gap-4"><TrainerClientsPanel t={t} /></div>}
      {tab === 'shift' && <ShiftTab userId={id} />}
      {tab === 'pay' && <PayTab userId={id} />}
        </div>
        <aside aria-label="Pay slip" className="lg:sticky lg:top-4 lg:order-last max-lg:-order-1">
      {payroll.isPending ? <SkeletonCard className="mb-0 h-64 rounded-[var(--radius-lg)]" />
        : row?.has_settings ? <PaySlipCard slip={row} days={days.data ?? []} month={month} name={person?.full_name ?? person?.email ?? ''} />
        : (
          <section className="mb-0 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-dashed p-5">
            <div>
              <p className="font-semibold">Pay isn’t set up</p>
              <p className="mt-1 text-sm text-muted-foreground">Add their salary and cut rules to see what to pay each month.</p>
            </div>
            <button type="button" onClick={() => setTab('pay')} className={rowActionBtn}>Set up pay</button>
          </section>
        )}

        </aside>
      </div>
    </>
  )
}
