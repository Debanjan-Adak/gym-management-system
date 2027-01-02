import { useGymProfile } from '@/features/public/api'
import { hello } from '../staff/comms/wa-text'
import { FilePdf, Fingerprint, Clock, Check, Phone, Plus, UserPlus, WhatsappLogo } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { CheckField, Field, primaryBtn } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Avatar, RowTag, rowActionBtn } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { useUnsaved, Window } from '@/components/shared/Window'
import { toast } from '@/lib/toast'
import { Unavailable } from '@/components/shared/Unavailable'
import { SkeletonCard, TableSkeleton } from '@/components/shared/Skeleton'
import { formatINR } from '@/lib/format'
import { isoWeekday, useClosedWeekdays } from '@/features/public/api'
import { useDirectory, useStaff, useTrainerStats } from './api'
import { todayIst } from './ist'
import { actionError } from '@/features/staff/staff-api'
import { useEnqueueMember } from './devices-api'
import { MonthInput } from '@/components/shared/DateInput'
import { DateNav } from '@/components/shared/DateNav'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { useSwipeStep } from '@/lib/useSwipeStep'
import { StaffPhotoSheet } from './StaffPhoto'
import { MonthCalendar } from '@/components/shared/MonthCalendar'
import { useWide } from './MemberPanel'
import { TeamList, type TeamRow } from './TeamList'
import { TrainerClientsPanel } from './TrainersPage'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { openWhatsApp, telHref, waHref } from '@/lib/contact'
import {
  monthLabel, monthOf, shiftMonth, useHasFingerprint, usePayroll, usePaySettings, useSavePay, useSaveWeek, useSetOverride,
  scansByDay, useAllShifts, useShifts, useStaffDays, useStaffScans, type PayrollRow, type StaffDay, type StaffScan,
} from './staff-api'
import { Spinner } from '@/components/ui/spinner'
import { btn, floatingBtn, tagCls } from '@/components/shared/styles'
import { DataToolbar } from '@/components/shared/DataTable'
import { TempPassword } from '../staff/TempPassword'
import { useGymName } from '../staff/comms/useGymName'
import { AddPersonSheet } from './AddPerson'
import { SalaryPayment } from './SalaryPayment'
import { exactINR, splitCuts, type CutRow } from './salary'
import { AttendanceDay } from './staff/AttendanceDay'
import { useDayParam } from './use-day'
import { CalendarButton } from '@/components/shared/CalendarButton'
import { hm } from './staff/day'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const roleName = (r: string) => r.charAt(0) + r.slice(1).toLowerCase()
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
  return <DateNav unit="month" label={monthLabel(month)} onPrev={() => onChange(shiftMonth(month, -1))} onNext={() => onChange(shiftMonth(month, 1))} canNext={month < current} className={className}
    pick={{ value: month, max: todayIst(), onPick: (d) => onChange(`${d.slice(0, 7)}-01`) }} />
}

/** The month alone in a pill ("Dec 2026"), where there is no room for the arrows. */
function MonthPill({ month, onChange, className = 'h-12' }: { month: string; onChange: (m: string) => void; /** Its height: 44px among a toolbar's filters. */ className?: string }) {
  return <MonthInput value={month} max={monthOf()} display={new Date(`${month}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })} onPick={onChange} className={`${className} shrink-0 rounded-full bg-secondary px-3 text-base font-semibold`} />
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

/** Who has come in today: first scan time, or "Not in yet", on real scans. */
function StaffToday({ people, names }: { people: { user_id: string; roles: string[] }[]; names: Map<string, string> }) {
  const directory = useDirectory()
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
          <RowGroup title={`In today: ${here} of ${people.length}`}>
            {people.map((x) => {
              const f = first.get(x.user_id)
              const name = names.get(x.user_id) ?? 'Staff'
              return (
                <Row
                  key={x.user_id}
                  to={`/owner/team/${x.user_id}`}
                  avatar={<Avatar name={name} path={directory.data?.get(x.user_id)?.avatar_path} />}
                  title={name}
                  line={x.roles.map(roleName).join(', ')}
                  status={f ? { label: clock(f.check_in), tone: 'good' } : { label: 'Not in yet', tone: 'neutral' }}
                />
              )
            })}
          </RowGroup>
        )}
      </QueryList>
    </div>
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
  const wide = useWide()
  if (shifts.isLoadingError) return <p role="alert" className="mb-4 text-base">Couldn’t load the shifts. <button type="button" onClick={() => void shifts.refetch()} className="min-h-11 underline">Try again</button></p>
  if (shifts.isLoading) return <SkeletonCard className="mb-4 h-72 rounded-[var(--radius-lg)]" />
  // A phone has no room for seven words a person: which shift it is, then the week as seven round letters.
  if (!wide) return (
    <section aria-label="Shift roster" className="flex flex-col gap-2">
      {people.map((x) => {
        const name = names.get(x.user_id) ?? 'Staff'
        const mine = ROSTER_DAYS.map((_, i) => by.get(`${x.user_id}|${i + 1}`))
        const kinds = [...new Set(mine.flatMap((s) => (s ? [shiftName(s.start_time)] : [])))]
        return (
          <Link key={x.user_id} to={`/owner/team/${x.user_id}?tab=shift`} className="kit-tone-ink kit-card kit-press flex flex-col gap-2 rounded-[var(--radius-lg)] p-4">
            <span className="flex items-baseline justify-between gap-2 text-base">
              <span className="min-w-0 truncate font-bold">{name}</span>
              <span className="shrink-0 text-muted-foreground">{kinds.join(', ') || 'No shift'}</span>
            </span>
            <span className="flex justify-between">
              {mine.map((s, i) => (
                <span key={ROSTER_DAYS[i]} className={`grid size-8 place-items-center rounded-full text-sm font-bold ${s ? 'bg-accent text-accent-foreground' : 'bg-foreground/10 text-muted-foreground'} ${i + 1 === today ? 'outline-2 outline-offset-2 outline-foreground' : ''}`}>
                  <span aria-hidden="true">{ROSTER_DAYS[i].slice(0, 1)}</span><span className="sr-only">{ROSTER_DAYS[i]} {s ? shiftName(s.start_time) : 'off'}</span>
                </span>
              ))}
            </span>
          </Link>
        )
      })}
    </section>
  )
  return (
    <section aria-label="Shift roster" className="kit-tone-ink kit-card mb-4 overflow-hidden rounded-[var(--radius-lg)] px-4">
      <h2 className="pb-3 pt-4 text-lg font-extrabold lg:pt-4">Shift roster</h2>
      <div className="overflow-x-auto pb-4">
        <table className="w-full min-w-[34rem] border-separate border-spacing-y-1.5 text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col" className="w-40 pb-1 font-semibold xl:w-48">Staff</th>
              {ROSTER_DAYS.map((d, i) => <th key={d} scope="col" className={`pb-1 text-center font-semibold ${i + 1 === today ? 'text-foreground' : ''}`}>{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {people.map((x) => (
              <tr key={x.user_id}>
                <th scope="row" className="max-w-40 truncate pr-2 text-left font-semibold xl:max-w-48">{names.get(x.user_id) ?? 'Staff'}</th>
                {ROSTER_DAYS.map((d, i) => {
                  const sh = by.get(`${x.user_id}|${i + 1}`)
                  return (
                    <td key={d} className="px-1 text-center">
                      <span className={`inline-block w-full rounded-full px-1 py-1 text-sm font-bold ${sh ? 'bg-accent text-accent-foreground' : 'bg-foreground/10 text-muted-foreground'}`}>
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

/** Team and pay: everyone's pay for the month after cuts, and what each trainer brings in.
 *  With `role`, the same page for one kind of staff (the Receptionists tab). */
export function TeamPage({ role }: { role?: 'RECEPTIONIST' } = {}) {
  const [month, setMonth] = useMonthParam()
  const staff = useStaff()
  const directory = useDirectory()
  const payroll = usePayroll(month)
  const trainerStats = useTrainerStats(30)
  const wide = useWide()
  const [q, setQ] = useState('')
  const [params, setParams] = useSearchParams()
  type TeamView = 'staff' | 'today' | 'shifts' | 'log'
  const raw = params.get('view')
  const view: TeamView = raw === 'today' || raw === 'shifts' || raw === 'log' ? raw : 'staff'
  const day = useDayParam()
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
  const toPay = sum((p) => Number(p.net_pay))
  const [correcting, setCorrecting] = useState<{ userId: string; day: StaffDay } | null>(null)
  const money = (n: number) => (payroll.isPending || payroll.isLoadingError ? '–' : formatINR(n))
  const figures = [money(toPay), money(sum((p) => Number(p.monthly_salary))), money(sum((p) => Number(p.total_cut))), ...(role ? [] : [trainerStats.data ? formatINR(brought) : '–'])]
  const fit = figures.reduce((a, b) => (b.length > a.length ? b : a))
  const [adding, setAdding] = useState(false)
  const addPerson = () => setAdding(true)
  const calendar = view === 'log' && people.length > 0 ? <CalendarButton label="Pick another day" value={day.date} max={day.today} onPick={day.setDate} /> : undefined

  const team: TeamRow[] = found.map((s) => {
    const p = directory.data?.get(s.user_id)
    const row = pay.get(s.user_id)
    const t = stats.get(s.user_id)
    return {
      user_id: s.user_id,
      name: p?.full_name ?? p?.email ?? 'Staff',
      email: p?.email ?? null,
      phone: p?.phone ?? null,
      photo: p?.avatar_path ?? null,
      roles: s.roles.map(roleName).join(', '),
      salary: row?.has_settings ? Number(row.monthly_salary) : null,
      net: row?.has_settings ? Number(row.net_pay) : null,
      cut: row ? Number(row.total_cut) : 0,
      issues: row ? issues(row) : null,
      brought: t ? Number(t.membership_revenue) + Number(t.pt_fee_monthly) : null,
      status: s.suspended ? { label: 'Suspended', tone: 'bad' }
        : !row?.has_settings ? { label: 'Set up pay', tone: 'neutral' }
        : issues(row) || Number(row.total_cut) > 0 ? { label: 'Has cuts', tone: 'warn' }
        : { label: 'On track', tone: 'good' },
      to: `/owner/team/${s.user_id}?month=${month}`,
    }
  })

  return (
    <>
      {/* As on Members: the title line, the tiles, the toolbar, the heading, the list. On a PC the calendar sits before
          the tabs, so picking Attendance does not move them. */}
      <PageHead title={role ? 'Receptionists' : 'Team'}
        calendar={wide ? undefined : calendar}
        tabs={
          /* No taller than the title, so the page starts where Trainers does. */
          <div className="flex min-w-0 items-center gap-2 max-lg:w-full lg:-my-1">
            {wide && calendar}
            <div className="min-w-0 max-w-full max-lg:flex-1">
              <FilterTabs label="Team views" value={view} onChange={setView} tabs={[
                { id: 'staff', label: 'Staff', count: people.length },
                { id: 'today', label: 'Today' },
                { id: 'shifts', label: 'Shifts' },
                { id: 'log', label: 'Attendance' },
              ]} />
            </div>
          </div>
        } />
      {adding && <AddPersonSheet staff onClose={() => setAdding(false)} />}
      {!wide && <button type="button" data-floating onClick={addPerson} className={floatingBtn}><UserPlus weight="fill" aria-hidden="true" />Add staff</button>}

      {view === 'staff' && wide && (
        <div className={`mb-4 grid grid-cols-2 gap-2 ${role ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
          <Block tone="money" className={role ? 'col-span-2 lg:col-span-1' : ''} label="To pay" figure={money(toPay)} fit={fit} loading={payroll.isPending} />
          <Block tone="lilac" label="Salaries" figure={money(sum((p) => Number(p.monthly_salary)))} fit={fit} loading={payroll.isPending} />
          <Block tone="ink" label="Cuts" figure={money(sum((p) => Number(p.total_cut)))} fit={fit} owed loading={payroll.isPending} />
          {!role && <Block tone="yellow" label="Trainers, 30 days" figure={figures[3]} fit={fit} loading={trainerStats.isPending} />}
        </div>
      )}
      {/* Only pay goes by month: Today is today, and shifts are the same every week. Full month with arrows where it fits on the line. */}
      {view === 'staff' && (
        <DataToolbar search={q} onSearch={setQ} placeholder={role ? 'Search receptionists' : 'Search the team'}
          filters={wide ? <><div className="max-xl:hidden"><MonthSwitch month={month} onChange={setMonth} /></div><div className="xl:hidden"><MonthPill month={month} onChange={setMonth} className="h-11" /></div></> : <MonthPill month={month} onChange={setMonth} className="h-11" />}
          action={wide ? <button type="button" onClick={addPerson} className={btn('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />Add staff</button> : undefined}
        />
      )}
      {/* A phone gets the one figure the month comes down to; each person's cut is on their row and page. */}
      {view === 'staff' && !wide && <Block tone="money" size="wide" className="mb-4" label="To pay" figure={money(toPay)} loading={payroll.isPending} />}

      {view === 'today' && (people.length > 0 ? <StaffToday people={people} names={names} /> : <p className="text-base text-muted-foreground">Nobody to show yet</p>)}
      {view === 'shifts' && (people.length > 0 ? <ShiftRoster people={people} names={names} /> : <p className="text-base text-muted-foreground">Nobody to show yet</p>)}
      {view === 'log' && (people.length > 0 ? (
        <AttendanceDay
          people={people.map((x) => ({ user_id: x.user_id, name: names.get(x.user_id) ?? 'Staff', email: directory.data?.get(x.user_id)?.email ?? null, phone: directory.data?.get(x.user_id)?.phone ?? null, roles: x.roles.map(roleName).join(', ') }))}
          date={day.date}
          onCorrect={(userId, day) => setCorrecting({ userId, day })}
        />
      ) : <p className="text-base text-muted-foreground">Nobody to show yet</p>)}
      {correcting && <DaySheet userId={correcting.userId} day={correcting.day} onClose={() => setCorrecting(null)} />}
      {view === 'staff' && (
        <>
          {wide && (
            <div className="flex min-h-12 items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">{role ? 'Receptionists' : 'Staff and pay'} <span className="ml-2 tabular-nums text-muted-foreground" aria-live="polite">{staff.data ? found.length : ''}</span></h2>
            </div>
          )}
          <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={6} /> : undefined} query={staff} emptyTitle={role ? 'No receptionists' : 'No staff accounts'}>
            {() => <TeamList title={role ? 'Receptionists' : 'Staff'} rows={team} wide={wide} month={month} />}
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

/** Inside a Window, so closing it asks first only after a real change. */
function Unsaved({ on }: { on: boolean }) { useUnsaved(on); return null }

/** Correct a day: paid leave, or the real in and out times (e.g. a missed scan). */
export function DaySheet({ userId, day, onClose }: { userId: string; day: StaffDay; onClose: () => void }) {
  const save = useSetOverride(userId)
  const toTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '')
  const from = {
    kind: day.override_kind === 'EXCUSED' ? 'EXCUSED' as const : 'TIMES' as const,
    inT: toTime(day.first_in) || (day.shift_start?.slice(0, 5) ?? ''),
    outT: toTime(day.last_out) || (day.shift_end?.slice(0, 5) ?? ''),
  }
  const [kind, setKind] = useState<'EXCUSED' | 'TIMES'>(from.kind)
  const [inT, setIn] = useState(from.inT)
  const [outT, setOut] = useState(from.outT)
  const [note, setNote] = useState(day.override_note ?? '')
  const at = (t: string) => new Date(`${day.work_date}T${t}:00+05:30`).toISOString()
  const bad = kind === 'TIMES' && (!inT || !outT || outT <= inT)
  const title = new Date(`${day.work_date}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
  const done = () => { toast({ tone: 'done', title: 'Day saved' }); onClose() }
  const chip = 'min-h-11 flex-1 rounded-full border px-4 text-base font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'
  return (
    <Window
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          {day.override_kind && (
            <button type="button" disabled={save.isPending} onClick={() => save.mutate({ work_date: day.work_date, kind: null }, { onSuccess: done })} className={btn('danger', 'lg', 'mr-auto')}>
              Remove correction
            </button>
          )}
          <button type="button" disabled={bad || save.isPending} onClick={() => save.mutate({ work_date: day.work_date, kind, check_in: kind === 'TIMES' ? at(inT) : null, check_out: kind === 'TIMES' ? at(outT) : null, note }, { onSuccess: done })} className={primaryBtn}>
            {save.isPending ? <><Spinner />Saving…</> : 'Save day'}
          </button>
        </>
      }
    >
      <Unsaved on={kind !== from.kind || inT !== from.inT || outT !== from.outT || note !== (day.override_note ?? '')} />
      <div className="flex flex-col gap-6">
        <p className="text-base text-muted-foreground">
          Shift {clockOf(day.shift_start)} to {clockOf(day.shift_end)}. {!day.first_in ? 'No scans.' : day.last_out ? `Scanned ${clock(day.first_in)} to ${clock(day.last_out)}.` : `Scanned in ${clock(day.first_in)}, no scan out.`}
        </p>
        <div role="radiogroup" aria-label="Correction" className="flex gap-2">
          <button type="button" role="radio" aria-checked={kind === 'TIMES'} onClick={() => setKind('TIMES')} className={chip}>Set the times</button>
          <button type="button" role="radio" aria-checked={kind === 'EXCUSED'} onClick={() => setKind('EXCUSED')} className={chip}>Paid leave</button>
        </div>
        {kind === 'TIMES' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Came in" type="time" value={inT} onChange={(e) => setIn(e.target.value)} />
            <Field label="Left" type="time" value={outT} onChange={(e) => setOut(e.target.value)} error={inT && outT && outT <= inT ? 'After the in time' : undefined} />
          </div>
        )}
        <Field label="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Doctor’s appointment" />
        {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
      </div>
    </Window>
  )
}

/** Each in and out of one day: "6:02 am to 2:05 pm", "3:10 pm to …". */
function ScanPairs({ scans }: { scans: StaffScan[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Ins and outs">
      {scans.map((x) => (
        <li key={x.check_in} className="rounded-full bg-[var(--surface-2)] px-2 py-1 text-sm font-medium tabular-nums">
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
    <QueryList query={scans} emptyTitle="No scans this month" >
      {(rows) => (
        <RowGroup title="Ins and outs">
          {scansByDay(rows).map((g) => {
            const label = new Date(`${g.date}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
            const mins = minutesIn(g.scans)
            const who = names ? names.get(g.user_id) ?? 'Staff' : label
            return (
              <li key={`${g.date}-${g.user_id}`} className="flex flex-col gap-2 py-2">
                <p className="flex items-center justify-between gap-3 text-base font-bold">
                  <span className="min-w-0 break-words">{who}{names && <span className="kit-note ml-2 font-medium">{label}</span>}</span>
                  {!!mins && <span className="shrink-0 tabular-nums">{hm(mins)}</span>}
                </p>
                <ScanPairs scans={g.scans} />
              </li>
            )
          })}
        </RowGroup>
      )}
    </QueryList>
  )
}

// How a day reads on the month calendar: the fill of its circle. Every cell's name says it in words too, and an absent day is struck through.
type Kind = 'ok' | 'issue' | 'absent' | 'leave' | 'off' | 'later'
const KIND: Record<Kind, { label: string; mark: string }> = {
  ok: { label: 'On time', mark: 'bg-accent text-accent-foreground' },
  issue: { label: 'Late or short', mark: 'border-[3px] border-[var(--warning)] text-foreground' },
  absent: { label: 'Absent', mark: 'bg-[var(--status-bad)] text-[var(--status-fg)] line-through decoration-2' },
  leave: { label: 'Paid leave', mark: 'bg-[var(--status-info)] text-[var(--status-fg)]' },
  off: { label: 'Day off', mark: 'text-muted-foreground' },
  later: { label: 'Still to come', mark: 'border-2 border-dashed border-[var(--border-strong)] text-muted-foreground' },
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

/** The month at a glance: a calendar coloured by how each day went with the chosen day's times in the same card, then only
 *  the days with a problem. Days off and days still to come are never listed. */
function DaysTab({ userId, month, onMonth }: { userId: string; month: string; /** A phone changes the month on the calendar itself, by arrow or by swipe. */ onMonth?: (m: string) => void }) {
  const days = useStaffDays(userId, month)
  const scans = useStaffScans([userId], month)
  const [open, setOpen] = useState<StaffDay | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const step = (n: number) => { const x = new Date(`${month.slice(0, 7)}-01T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10) }
  const canNext = step(1) <= todayIst()
  const go = (m: string) => { setPicked(null); onMonth?.(`${m.slice(0, 7)}-01`) }
  const swipe = useSwipeStep(onMonth ? () => go(step(-1)) : null, onMonth && canNext ? () => go(step(1)) : null)
  const nav = onMonth && (
    <DateNav unit="month" label={new Date(`${month}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
      onPrev={() => go(step(-1))} onNext={() => go(step(1))} canNext={canNext} pick={{ value: month, max: todayIst(), onPick: go }} className="mb-4 justify-between" />
  )
  const byDate = new Map(scansByDay(scans.data ?? []).map((g) => [g.date, g.scans]))
  // No pay rules yet: nothing is judged, but the ins and outs are still worth seeing.
  if (days.data?.length === 0) return <>{nav}<ScansList userIds={[userId]} month={month} /></>

  return (
    <>
      <QueryList query={days} emptyTitle="No days counted yet" emptyHint="Save their pay rules to start counting.">
        {(rows) => {
          const byDay = new Map(rows.map((d) => [d.work_date, d]))
          const counts = new Map<Kind, number>()
          for (const d of rows) counts.set(kindOf(d), (counts.get(kindOf(d)) ?? 0) + 1)
          const live = [...rows].reverse().find((d) => d.state !== 'UPCOMING' && d.state !== 'OFF')
          const sel = byDay.get(picked ?? '') ?? live
          const problems = [...rows].reverse().filter((d) => ['issue', 'absent'].includes(kindOf(d)))
          const editable = (d: StaffDay) => d.state !== 'OFF' && d.state !== 'UPCOMING'
          const correct = (d: StaffDay) => (
            <button type="button" onClick={() => setOpen(d)} aria-label={`Correct ${dayLabel(d.work_date)}`} className={btn('secondary', 'md', 'shrink-0')}>Correct</button>
          )
          return (
            <div className="grid gap-4">
              <section aria-label="Month calendar" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
                {nav}
                <div {...swipe}>
                  <MonthCalendar month={month} today={todayIst()} chosen={sel?.work_date} onPick={setPicked} canPick={(d) => byDay.has(d)} look={(date) => {
                    const d = byDay.get(date)
                    return d && { className: KIND[kindOf(d)].mark, label: `${KIND[kindOf(d)].label}${d.state === 'INSIDE' ? ', at work now' : ''}${d.override_kind ? ', corrected' : ''}` }
                  }} />
                </div>
                <ul aria-label="Days by kind" className="flex flex-wrap gap-x-4 gap-y-2 pt-3 text-base">
                  {(Object.keys(KIND) as Kind[]).filter((k) => k !== 'off' && counts.get(k)).map((k) => (
                    <li key={k} className="inline-flex items-center gap-2"><span aria-hidden="true" className={`size-4 rounded-full ${KIND[k].mark}`} />{KIND[k].label}<span className="font-bold tabular-nums">{counts.get(k)}</span></li>
                  ))}
                </ul>
                {sel && (
                  <div aria-live="polite" className="mt-4 flex flex-col gap-2 border-t border-[var(--border-strong)] pt-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-lg font-extrabold leading-6">{dayLabel(sel.work_date)}</h3>
                        <p className="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-base font-bold">
                          {KIND[kindOf(sel)].label}
                          {(STATE[sel.state] ?? STATE.OFF).label(sel) !== KIND[kindOf(sel)].label && <RowTag tone={(STATE[sel.state] ?? STATE.OFF).tone}>{(STATE[sel.state] ?? STATE.OFF).label(sel)}</RowTag>}
                        </p>
                      </div>
                      {editable(sel) && correct(sel)}
                    </div>
                    {dayMeta(sel) && <p className="kit-note text-base">{dayMeta(sel)}</p>}
                    {(byDate.get(sel.work_date)?.length ?? 0) > 1 && <ScanPairs scans={byDate.get(sel.work_date)!} />}
                  </div>
                )}
              </section>

              <RowGroup title="Days with a problem" count={problems.length} empty="No late, short or absent days this month">
                {problems.map((d) => (
                  <Row
                    key={d.work_date}
                    title={dayLabel(d.work_date)}
                    line={<span className="flex min-w-0 items-center gap-2">
                      <span className={tagCls(d.state === 'ABSENT' ? 'bad' : 'warn')}>{d.is_late ? `${hm(d.late_minutes)} late` : d.is_early ? `${hm(d.early_minutes)} early` : d.is_short ? `${hm(d.short_minutes)} short` : (STATE[d.state] ?? STATE.OFF).label(d)}</span>
                      {d.first_in && <span className="truncate max-sm:hidden">{clock(d.first_in)} to {d.last_out ? clock(d.last_out) : '\u2026'}</span>}
                    </span>}
                    menu={correct(d)}
                  />
                ))}
              </RowGroup>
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

/** Tells the staff page that a tab holds typed changes, so changing tabs can ask first. */
function useEdited(flag: { current: boolean }, on: boolean) {
  useEffect(() => {
    flag.current = on
    return () => { flag.current = false }
  }, [flag, on])
}

function ShiftTab({ userId, edited }: { userId: string; edited: { current: boolean } }) {
  const shifts = useShifts(userId)
  const save = useSaveWeek(userId)
  const closedWeekly = useClosedWeekdays()
  const wide = useWide()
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
  useEdited(edited, !!week && JSON.stringify(week) !== saved)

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
  const key = (d: DayForm) => `${d.start}|${d.end}|${d.hours}`
  const perDay = perDayPick ?? new Set(working.map(key)).size > 1
  const lead = working[0] ?? week[0]
  const setAll = (v: Partial<DayForm>) => { save.reset(); setWeek((w) => w!.map((d) => ({ ...d, ...v }))) }
  const toggles = (big: boolean) => week.map((d, i) => (
    <button key={WEEKDAYS[i]} type="button" aria-pressed={d.on && !isClosed(i)} disabled={isClosed(i)}
      aria-label={`${WEEKDAYS[i]}${isClosed(i) ? ', gym closed' : ''}`} onClick={() => set(i, { on: !d.on })}
      className={big ? 'grid h-12 min-w-0 place-items-center disabled:opacity-40' : undefined}>
      <span aria-hidden="true" className={big ? `grid size-10 place-items-center rounded-full text-base font-bold transition-colors duration-[var(--dur-fast)] ${d.on && !isClosed(i) ? 'bg-accent text-accent-foreground' : 'border border-[var(--border-strong)]'}` : undefined}>{big ? WEEKDAYS[i].slice(0, 1) : <Check size={18} weight="bold" />}</span>
    </button>
  ))
  const timeInputs = (d: DayForm, name: string, apply: (v: Partial<DayForm>) => void) => (
    <>
      <Field label="Entry" type="time" aria-label={`${name} entry`} value={d.start} onChange={(e) => apply({ start: e.target.value, hours: e.target.value && d.end ? hoursText(Math.max(0, span(e.target.value, d.end))) : d.hours })} />
      <Field label="Exit" type="time" aria-label={`${name} exit`} value={d.end} onChange={(e) => apply({ end: e.target.value, hours: d.start && e.target.value ? hoursText(Math.max(0, span(d.start, e.target.value))) : d.hours })} />
      <Field label={wide ? 'Hours' : 'Hours they must work'} inputMode="decimal" aria-label={`${name} hours needed`} value={d.hours} onChange={(e) => apply({ hours: e.target.value })} />
    </>
  )
  const firstError = errors.find(Boolean)
  return (
    // Bento: the week tile on the left, the times and Save beside it on PC (under it on phones), so nothing sits empty.
    <div className="grid gap-3">
    {!wide && (
      <section aria-label="Days on shift" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
        <p className="flex items-baseline justify-between gap-3 text-lg font-extrabold">Works on<span aria-live="polite" className="kit-note text-base font-bold">{working.length} {working.length === 1 ? 'day' : 'days'}, {hoursText(weekMinutes)} h a week</span></p>
        <div role="group" aria-label="Days on shift" className="-mx-2 grid grid-cols-7">{toggles(true)}</div>
      </section>
    )}
    {wide && <section className="odl-habit-tracker" aria-labelledby="shift-title">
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
                <Clock size={28} weight="fill" className="shrink-0" aria-hidden="true" />
                <div>
                  <p className="odl-title">On shift</p>
                  <p className="odl-streak"><span>{working.length ? WEEKDAYS.filter((_, i) => week[i].on && !isClosed(i)).map((w) => w.slice(0, 3)).join(', ') : 'Tap the days'}</span></p>
                </div>
              </div>
              <div className="odl-days" role="group" aria-label="Days on shift">
                {toggles(false)}
              </div>
            </li>
          </ul>
        </div>

      </div>
    </section>}
    <section aria-label="Times" className="kit-tone-ink kit-card flex flex-col gap-3 rounded-[var(--radius-lg)] p-4">
        {working.length === 0 && <p className="text-base text-muted-foreground">Tap the days they work to set their times.</p>}
        {working.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <p className="text-base font-bold">Times</p>
              <CheckField label="Different times each day" checked={perDay} onChange={(e) => { setPerDay(e.target.checked); if (!e.target.checked) setAll({ start: lead.start, end: lead.end, hours: lead.hours }) }} />
            </div>
            {perDay ? (
              <ul className="flex flex-col gap-2">
                {week.map((d, i) => d.on && !isClosed(i) && (
                  <li key={WEEKDAYS[i]} className={wide ? 'grid grid-cols-[3rem_repeat(3,minmax(0,1fr))] items-end gap-2' : 'grid grid-cols-2 gap-x-2 gap-y-3 border-t border-[var(--border-strong)] py-4 first:border-0 first:pt-0 [&>:last-child]:col-span-2'}>
                    <span className={wide ? 'pb-3 text-base font-bold' : 'col-span-2 text-lg font-extrabold leading-6'}>{wide ? WEEKDAYS[i].slice(0, 3) : WEEKDAYS[i]}</span>
                    {timeInputs(d, WEEKDAYS[i], (v) => set(i, v))}
                  </li>
                ))}
              </ul>
            ) : (
              <div className={wide ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-x-2 gap-y-4 [&>:last-child]:col-span-2'}>{timeInputs(lead, 'Every day', setAll)}</div>
            )}
            {firstError && <p role="alert" className="text-base text-[var(--danger)]">{firstError}</p>}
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
    <div className="sticky bottom-[calc(max(env(safe-area-inset-bottom),1rem)+5rem)] z-10 -mx-4 mt-3 flex items-center justify-end gap-3 border-t bg-[var(--tile-ink)] px-4 py-3 lg:static lg:mx-0 lg:border-0 lg:px-0 lg:pb-0">
      <span aria-live="polite" className="mr-auto text-base">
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
  { value: 'FLAT_AFTER_N', label: 'Flat cut after bad days' },
] as const

function PayTab({ userId, edited }: { userId: string; edited: { current: boolean } }) {
  const current = usePaySettings(userId)
  const save = useSavePay(userId)
  const shifts = useShifts(userId)
  const closedWeekly = useClosedWeekdays()
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  const [f, setF] = useState<Record<string, string | boolean> | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  // What the form opened with: a person with no pay rules yet has nothing saved, but nothing typed either.
  const [opened, setOpened] = useState('')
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
    setOpened(JSON.stringify(init))
    // A person with no pay rules yet has nothing saved, so the form starts as unsaved.
    setSaved(c ? JSON.stringify(init) : null)
  }, [current.isPending, current.data, f, today])
  useEdited(edited, !!f && JSON.stringify(f) !== (saved ?? opened))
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
  const chip = 'min-h-11 rounded-full border px-4 text-base font-semibold text-left aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'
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
    <section className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
      <h2 className="mb-4 text-lg font-extrabold">Pay and cuts</h2>
      <div className="grid gap-6 lg:grid-cols-2">
        <Field label="Monthly salary (₹)" inputMode="decimal" value={String(f.salary)} onChange={(e) => set('salary', e.target.value)} error={err.salary || undefined} />
        <Field label="Count from" type="date" value={String(f.from)} onChange={(e) => set('from', e.target.value)} error={err.from || undefined} />
        <Field label="Minutes allowed late or short" inputMode="numeric" value={String(f.grace)} onChange={(e) => set('grace', e.target.value)} error={err.grace || undefined} />
      </div>

      <fieldset className="mt-6">
        <legend className="mb-1 text-base font-bold">What makes a bad day</legend>
        <div className="grid sm:grid-cols-2">
          <CheckField label="Coming in late" checked={!!f.late} onChange={(e) => set('late', e.target.checked)} />
          <CheckField label="Leaving early" checked={!!f.early} onChange={(e) => set('early', e.target.checked)} />
          <CheckField label="Fewer hours than needed" checked={!!f.short} onChange={(e) => set('short', e.target.checked)} />
          <CheckField label="Not coming (absent)" checked={!!f.absent} onChange={(e) => set('absent', e.target.checked)} />
        </div>
      </fieldset>

      <div className="mt-6 flex flex-col gap-2">
        <p id="rule-l" className="text-base font-bold">How a bad day is cut</p>
        <div role="radiogroup" aria-labelledby="rule-l" className="flex flex-wrap gap-2">
          {RULES.map((r) => (
            <button key={r.value} type="button" role="radio" aria-checked={f.mode === r.value} onClick={() => set('mode', r.value)} className={chip}>{r.label}</button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <Field label="Cut (%)" inputMode="decimal" value={String(f.pct)} onChange={(e) => set('pct', e.target.value)} error={err.pct || undefined} />
        {f.mode === 'FLAT_AFTER_N' && <Field label="Bad days allowed" inputMode="numeric" value={String(f.n)} onChange={(e) => set('n', e.target.value)} error={err.n || undefined} />}
      </div>

      {f.absent && (
        <div className="mt-6 flex flex-col gap-2">
          <p id="abs-l" className="text-base font-bold">An absent day</p>
          <div role="radiogroup" aria-labelledby="abs-l" className="flex flex-wrap gap-2">
            <button type="button" role="radio" aria-checked={f.absentMode === 'FULL_DAY'} onClick={() => set('absentMode', 'FULL_DAY')} className={chip}>Loses the whole day’s pay</button>
            <button type="button" role="radio" aria-checked={f.absentMode === 'CUT'} onClick={() => set('absentMode', 'CUT')} className={chip}>Counts as a bad day</button>
          </div>
        </div>
      )}

      {preview && <p className="mt-6 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3 text-base">{preview}</p>}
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
export function PaySlipCard({ slip, days, month, name, phone, cutRows }: { slip: Slip; days: StaffDay[]; month: string; name: string; /** Their number, on the owner's page: adds a button that opens their own WhatsApp chat. */ phone?: string | null; /** The owner's page: every cut with its date and reason, under the person's own heading. */ cutRows?: CutRow[] }) {
  const merged = !!cutRows
  const gym = useGymName()
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'error'>('idle')
  const money = (n: number) => exactINR(Number(n))
  const lines: { label: string; note?: string; value: string; cut?: boolean }[] = [
    { label: 'Monthly salary', value: money(slip.monthly_salary) },
    ...(cutRows ? cutRows.map((c) => ({
      label: c.date ? slipDay(c.date) : c.reason,
      note: c.date ? c.reason : undefined,
      value: c.amount === null ? c.without! : `${c.amount < 0 ? '+ ' : ''}${money(Math.abs(c.amount))}`,
      cut: c.amount !== null && c.amount > 0,
    })) : [
      ...(Number(slip.absent_cut) > 0 ? [{ label: 'Absent', note: `${slip.absent_days} ${slip.absent_days === 1 ? 'day' : 'days'} × ${money(slip.day_pay)}`, value: money(slip.absent_cut), cut: true }] : []),
      ...(Number(slip.bad_day_cut) > 0 ? [{ label: 'Late, left early or short', note: `${slip.bad_days} ${slip.bad_days === 1 ? 'day' : 'days'}`, value: money(slip.bad_day_cut), cut: true }] : []),
    ]),
  ]
  const counts = [
    { label: 'Present', value: `${slip.days_present}/${slip.working_days}` },
    { label: 'Late', value: slip.late_days },
    { label: 'Left early', value: slip.early_days },
    { label: 'Short hours', value: slip.short_days },
    { label: 'Absent', value: slip.absent_days },
    { label: 'Paid leave', value: slip.excused_days },
  ]
  const cuts = Number(slip.total_cut)
  const chat = phone ? waHref(phone, [
    `Hi ${name.split(' ')[0]}, here is your pay slip from ${gym} for ${monthLabel(month)}.`,
    lines.map((l) => `${l.label}${l.note ? ` (${l.note})` : ''}: ${l.cut ? '- ' : ''}${l.value}`).join('\n'),
    cuts > 0 && `Total cut: ${money(cuts)}`,
    `To pay: ${money(slip.net_pay)}`,
  ].filter(Boolean).join('\n\n')) : null
  // On the person's page Present, Late and Absent have their own tiles, and a line of zero says nothing.
  const counted = counts.filter((c) => !merged || (!('Present Late Absent'.split(' ').includes(c.label)) && c.value !== 0))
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
  return (
    <section aria-labelledby="slip-title" className={merged ? 'kit-tone-ink bg-[var(--tile-ink)]' : 'kit-tone-ink kit-card mb-4 overflow-hidden rounded-[var(--radius-lg)]'}>
      <header className="flex items-center justify-between gap-3 border-b p-4 lg:px-6">
        <div className={merged ? 'sr-only' : 'min-w-0'}>
          <h2 id="slip-title" className="text-lg font-extrabold">Pay slip · {monthLabel(month)}</h2>
          <p className="truncate text-base text-muted-foreground">{name}</p>
        </div>
        {merged && <p aria-hidden="true" className="whitespace-nowrap text-lg font-extrabold">Pay slip</p>}
        <div className="flex shrink-0 items-center gap-2">
          {chat && <button type="button" onClick={() => openWhatsApp(chat)} aria-label={`Send the pay slip to ${name} on WhatsApp`} className={rowActionBtn}><WhatsappLogo size={20} weight="fill" aria-hidden="true" />Send</button>}
          <button type="button" onClick={() => void download()} disabled={pdf === 'busy'} className={rowActionBtn}>
            <FilePdf size={18} aria-hidden="true" />
            {pdf === 'busy' ? <><Spinner />Preparing…</> : 'PDF'}
          </button>
        </div>
      </header>
      {pdf === 'error' && <p role="alert" className="px-4 pt-3 text-base text-[var(--danger)] lg:px-6">Couldn’t make the PDF. Try again.</p>}

      <table className="w-full text-base">
        <thead>
          <tr className="text-left text-sm font-semibold text-muted-foreground">
            <th scope="col" className="px-4 pb-2 pt-4 font-semibold lg:px-6">Item</th>
            <th scope="col" className="px-4 pb-2 pt-4 text-right font-semibold lg:px-6">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={`${l.label}-${l.note ?? ''}`} className="border-t">
              <th scope="row" className="px-4 py-3 text-left font-medium lg:px-6">
                {l.label}
                {l.note && <span className="block text-sm font-normal text-muted-foreground">{l.note}</span>}
              </th>
              <td className={`whitespace-nowrap px-4 py-3 text-right tabular-nums lg:px-6 ${l.cut ? 'text-[var(--danger)]' : l.value.includes('₹') ? 'money' : ''}`}>{l.cut ? `− ${l.value}` : l.value}</td>
            </tr>
          ))}
          {merged && cuts > 0 && (
            <tr className="border-t-2 border-[var(--border-strong)]">
              <th scope="row" className="px-4 py-3 text-left font-bold lg:px-6">Total cut</th>
              <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-[var(--danger)] lg:px-6">− {money(cuts)}</td>
            </tr>
          )}
          {lines.length === 1 && (
            <tr className="border-t text-muted-foreground">
              <th scope="row" className="px-4 py-3 text-left font-normal lg:px-6">Cuts</th>
              <td className="px-4 py-3 text-right lg:px-6">None</td>
            </tr>
          )}
        </tbody>
        {!merged && <tfoot>
          <tr className="border-t-2 border-[var(--border-strong)] bg-secondary/60">
            <th scope="row" className="px-4 py-4 text-left text-base font-extrabold lg:px-6">To pay</th>
            <td className="whitespace-nowrap px-4 py-4 text-right text-2xl font-extrabold tabular-nums money lg:px-6">{money(slip.net_pay)}</td>
          </tr>
        </tfoot>}
      </table>

      {(slip.working_days === 0 || counted.length > 0) && <div className="border-t p-4 lg:px-6">
        <h3 className={merged ? 'sr-only' : 'mb-2 text-sm font-semibold text-muted-foreground'}>Attendance</h3>
        {slip.working_days === 0 ? (
          <p className="text-base text-muted-foreground">No shift days this month.</p>
        ) : (
          <dl className="flex flex-col gap-2">
            {counted.map((c) => (
              <div key={c.label} className={`flex items-center justify-between gap-3 text-base ${c.value === 0 ? 'text-muted-foreground' : ''}`}>
                <dt>{c.label}</dt>
                <dd className="font-bold tabular-nums">{c.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>}
    </section>
  )
}

/** 'slip' is a phone's own first tab; a PC shows the pay beside the tabs at all times. */
type Tab = 'slip' | 'days' | 'clients' | 'shift' | 'pay'

export function StaffDetailPage() {
  const { id = '' } = useParams()
  const [month, setMonth] = useMonthParam()
  const [params, setParams] = useSearchParams()
  const goTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p }, { replace: true })
  const edited = useRef(false)
  const [leaveTo, setLeaveTo] = useState<Tab | null>(null)
  const setTab = (t: Tab) => (edited.current ? setLeaveTo(t) : goTab(t))
  const directory = useDirectory()
  const staff = useStaff()
  const payroll = usePayroll(month)
  const trainerStats = useTrainerStats(30)
  const fp = useHasFingerprint(id)
  const days = useStaffDays(id, month)
  const enqueue = useEnqueueMember()
  const [photo, setPhoto] = useState(false)
  const person = directory.data?.get(id)
  const name = person?.full_name ?? person?.email ?? 'Staff'
  const roles = (staff.data ?? []).filter((r) => r.user_id === id).map((r) => r.role)
  const row = payroll.data?.find((p) => p.user_id === id)
  const slip = row?.has_settings ? row : null
  const t = trainerStats.data?.find((x) => x.trainer_user_id === id)
  const settings = usePaySettings(id)
  const cutRows = slip && days.data && settings.data ? splitCuts(slip, days.data, settings.data) : null
  // Trainers get a Clients tab (their figures, cut and clients); everyone has days, shift and pay settings.
  const wide = useWide()
  const tabs: { id: Tab; label: string }[] = wide ? [
    { id: 'days', label: 'Days' }, ...(t ? [{ id: 'clients' as const, label: 'Clients' }] : []),
    { id: 'shift', label: 'Weekly shift' }, { id: 'pay', label: 'Pay settings' },
  ] : [
    { id: 'slip', label: 'Pay' }, { id: 'days', label: 'Days' }, { id: 'shift', label: 'Shift' }, ...(t ? [{ id: 'clients' as const, label: 'Clients' }] : []),
  ]
  const asked = params.get('tab')
  const tab: Tab = asked === 'pay' || tabs.some((x) => x.id === asked) ? (asked as Tab) : tabs[0].id
  const tel = telHref(person?.phone)
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const wa = waHref(person?.phone, hello(person?.full_name, gym))
  const round = 'grid size-12 shrink-0 place-items-center rounded-full bg-foreground/10'

  const profile = (
    <section aria-label="Profile" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <div className="flex items-center gap-3">
        <Avatar zoom big={wide} name={name} path={person?.avatar_path} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <h1 className="max-w-full break-words text-xl font-black leading-7 lg:text-2xl lg:leading-8">{name}</h1>
          {/* The tags come with the staff list: their line is held so the tabs do not drop. */}
          <p className="flex min-h-6 flex-wrap items-center gap-2">
            {roles.map((r) => <RowTag key={r} tone="info">{roleName(r)}</RowTag>)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {tel && <a href={tel} aria-label={`Call ${name}`} className={round}><Phone size={24} weight="fill" aria-hidden="true" /></a>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${name}`} className={round}><WhatsappLogo size={24} weight="fill" aria-hidden="true" /></a>}
        {!roles.includes('OWNER') && (
          <RowMenu label="Staff actions">
            {(close) => (
              <>
                <MenuItem onClick={() => { close(); setPhoto(true) }}>{person?.avatar_path ? 'Change photo' : 'Add photo'}</MenuItem>
              </>
            )}
          </RowMenu>
        )}
        {/* On a phone the month sits with what it changes: here for Pay, on the calendar itself for Days. */}
        {(wide || tab === 'slip') && <div className="ml-auto"><MonthPill month={month} onChange={setMonth} /></div>}
      </div>
      {!roles.includes('OWNER') && <TempPassword userId={id} name={person?.full_name} />}
      {wide && person?.full_name && person.email && <p className="kit-note text-base [overflow-wrap:anywhere]">{person.email}</p>}
    </section>
  )
  // What is left to pay on top, the slip that makes it up underneath.
  const failed = payroll.isLoadingError ? payroll : days.isLoadingError ? days : settings.isLoadingError ? settings : null
  const pay = failed ? <Unavailable error={failed.error} onRetry={() => void failed.refetch()} /> : (
    <div className="flex flex-col gap-2">
      <SalaryPayment key={month} userId={id} month={month} net={slip ? Number(slip.net_pay) : null} loading={payroll.isPending} />
      {payroll.isPending || (slip && !cutRows) ? <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
        : slip ? <div className="overflow-hidden rounded-[var(--radius-lg)]"><PaySlipCard cutRows={cutRows!} slip={slip} days={days.data ?? []} month={month} name={name} phone={person?.phone} /></div>
        : <button type="button" onClick={() => setTab('pay')} className={btn('primary', 'lg', 'w-full')}>Set up pay</button>}
    </div>
  )
  const counts = (
    <div className="grid grid-cols-3 gap-2">
      <Block tone="ink" label="Present" loading={payroll.isPending} fit="000" figure={slip ? String(slip.days_present) : '\u2013'} unit={slip ? `/ ${slip.working_days}` : undefined} />
      <Block tone="ink" label="Late" loading={payroll.isPending} fit="000" figure={slip ? String(slip.late_days) : '\u2013'} />
      <Block tone="ink" label="Absent" loading={payroll.isPending} fit="000" figure={slip ? String(slip.absent_days) : '\u2013'} />
    </div>
  )
  const fingerprint = fp.data && !fp.data.linked && (
    <section aria-label="Fingerprint" className="kit-tone-ink kit-card flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] p-4">
      <Fingerprint size={24} weight="fill" aria-hidden="true" />
      <p className="min-w-48 flex-1 text-base">{fp.data.queued ? 'Waiting at the reader' : 'No fingerprint linked'}</p>
      {!fp.data.queued && (
        <button type="button" disabled={enqueue.isPending} onClick={() => enqueue.mutate(id)} className={btn('secondary', 'md', '!bg-foreground/10')}>
          {enqueue.isPending ? <><Spinner />Adding…</> : 'Add fingerprint'}
        </button>
      )}
      {enqueue.isError && <p role="alert" className="w-full text-base text-[var(--danger)]">{actionError(enqueue.error, enqueue.error.message === 'Already in the queue' ? enqueue.error.message : 'Couldn’t add. Try again.')}</p>}
    </section>
  )
  const photoSheet = <StaffPhotoSheet open={photo} onClose={() => setPhoto(false)} userId={id} name={name} path={person?.avatar_path} />
  const leaveSheet = <ConfirmSheet open={!!leaveTo} title="Leave without saving?" body="Your changes will be lost." confirmLabel="Leave" danger
    onConfirm={() => { edited.current = false; if (leaveTo) goTab(leaveTo); setLeaveTo(null) }} onClose={() => setLeaveTo(null)} />

  // A phone shows who it is, the tabs, and only what the chosen tab is about.
  if (!wide) return (
    <div className="flex min-w-0 flex-col gap-4">
      {profile}
      {photoSheet}
      {leaveSheet}
      <FilterTabs label="Staff sections" tabs={tabs} value={tab === 'pay' ? 'slip' : tab} onChange={setTab} />
      {tab === 'slip' && <>{pay}{slip && <button type="button" onClick={() => setTab('pay')} className={btn('secondary', 'lg', 'w-full')}>Change salary and cuts</button>}</>}
      {tab === 'pay' && <><PayTab userId={id} edited={edited} /><button type="button" onClick={() => setTab('slip')} className={btn('secondary', 'lg', 'w-full')}>Back to the pay slip</button></>}
      {tab === 'days' && <><DaysTab userId={id} month={month} onMonth={setMonth} />{fingerprint}</>}
      {tab === 'shift' && <ShiftTab userId={id} edited={edited} />}
      {tab === 'clients' && t && <TrainerClientsPanel t={t} part="phone" />}
    </div>
  )

  // PC: the person and their pay on the right, the month on the left.
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="flex min-w-0 flex-col gap-2 lg:col-start-2 lg:row-start-1">
        {profile}
        {photoSheet}
        {leaveSheet}
        {pay}
      </div>
      <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
        {counts}
        {fingerprint}
        <div className="max-w-full max-xl:[&_[role=tab]]:px-2 max-xl:[&_[role=tablist]]:flex-nowrap">
          <FilterTabs label="Staff sections" tabs={tabs} value={tab} onChange={setTab} />
        </div>
        {/* Held tall, so a new month or tab does not move the page while it loads. */}
        <div className="flex min-h-[40rem] min-w-0 flex-col gap-4">
          {tab === 'days' && <DaysTab userId={id} month={month} />}
          {tab === 'clients' && t && <><TrainerClientsPanel t={t} part="main" /><TrainerClientsPanel t={t} part="side" /></>}
          {tab === 'shift' && <ShiftTab userId={id} edited={edited} />}
          {tab === 'pay' && <PayTab userId={id} edited={edited} />}
        </div>
      </div>
    </div>
  )
}
