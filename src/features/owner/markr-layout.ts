// Which columns of each kind of record lead its row in an answer of markr. Intelligence, and the page behind it.
// Pure, so it can be tested. The ids and column names are those of supabase/functions/markr-ai/lookups.ts.

export type Table = { id: string; title: string; columns: string[]; rows: (string | number | null)[][]; total: number }
export type Cell = string | number | null

const NAMES = ['Name', 'Member', 'Title', 'Trainer', 'Staff', 'Machine']
const FIGURES = ['Balance', 'Amount', 'To pay', 'Days left', 'Birthday', 'Visits', 'Client visits', 'Average', 'Plan ends', 'Status']

/** `title`: the first of these that the list has. `figure`: null for none. `line`: what goes under the title, in full. */
type Spec = { title?: string[]; figure?: string | null; line?: string[] | 'all' }
const SPECS: Record<string, Spec> = {
  health: { line: 'all' },
  'person-plans': { line: ['Started', 'Ends', 'Price', 'Discount'] },
  'person-payments': { line: ['Method', 'Status'] },
  'person-bills': { line: ['Status', 'Total', 'Due'] },
  'person-visits': { figure: null, line: ['Left', 'Minutes'] },
  'person-complaints': { line: ['Raised', 'Category', 'Action taken'] },
  'complaints-all': { line: ['By', 'Raised', 'Action taken', 'Rating'] },
  'person-appointments': { title: ['Starts'], line: ['Member', 'Trainer'] },
  appointments: { line: ['Starts', 'Trainer'] },
  'person-freezes': { line: ['Frozen on', 'Days', 'Due back', 'Resumed', 'Reason'] },
  'person-yoga': { figure: 'Change', line: ['Why', 'Note'] },
  'money-monthly': { figure: 'Collected', line: ['Net', 'Expenses', 'Refunds', 'Target'] },
  'payment-methods': { figure: 'Collected', line: ['Payments', 'Refunded', 'Net'] },
  refunds: { line: ['Date', 'Status', 'Reason'] },
  plans: { figure: 'Price', line: ['Type', 'Days', 'Status', 'Free yoga classes'] },
  'membership-movement': { line: ['New', 'Renewals', 'Ended', 'Did not return', 'Churn %'] },
  retention: { line: ['At the start', 'At the end', 'Kept', 'Kept %'] },
  admissions: { line: ['Registrations', 'Approved', 'First memberships'] },
  'usual-times': { line: ['Usually comes', 'Usually leaves', 'Usual minutes'] },
  'inside-now': { line: ['Who', 'Since'] },
  'expected-arrivals': { figure: 'Planning to come' },
  'daily-visits': { line: ['People'] },
  'yoga-weekend': { figure: null, line: ['Gym', 'Plan', 'Coming'] },
  'staff-days': { title: ['Date', 'Staff'], figure: 'State', line: ['Working days', 'Late', 'Left early', 'Absent', 'Excused', 'Late minutes', 'Worked minutes', 'Note'] },
  'staff-shifts': { line: ['Day', 'Starts', 'Ends'] },
  'salary-paid': { line: ['For month', 'Paid on', 'Method'] },
  'equipment-list': { line: ['Category', 'Brand', 'Model'] },
  'equipment-costs': { line: ['Date', 'Category', 'Note'] },
  posts: { line: ['Type', 'For', 'Published', 'Votes'] },
  'activity-log': { title: ['Action'], line: ['Who', 'When', 'Target'] },
}

export const blank = (v: Cell | undefined) => v == null || v === '' || v === '–' || v === 0

export function layout(t: Table) {
  const spec = SPECS[t.id]
  const at = (name: string) => t.columns.indexOf(name)
  const named = spec?.title?.map(at).find((i) => i >= 0)
  const title = named ?? Math.max(0, t.columns.findIndex((c) => NAMES.includes(c)))
  const own = spec?.figure ? at(spec.figure) : -1
  const figure = spec?.figure === null ? -1 : own >= 0 && own !== title ? own : FIGURES.map(at).find((i) => i >= 0 && i !== title) ?? -1
  const phone = at('Phone')
  const rest = t.columns.map((_, i) => i).filter((i) => i !== title && i !== figure && i !== phone && t.columns[i] !== 'Email')
  const line = spec?.line === 'all' ? rest : (spec?.line ?? []).map(at).filter((i) => i >= 0 && i !== title && i !== figure)
  return { title, phone, figure, rest, line, stacked: spec?.line === 'all', wraps: line.length > 0 }
}

/** Values that say what they are without their column's name. */
const BARE = /^(Plan|Issue|By|Method|Category|Conditions|Type|Status|Who|Why|Role|Reason)$/

/** What is written under a row's title: nothing, one line, or (health notes) one line for each thing recorded. */
export function underTitle(t: Table, r: Cell[]): string[] {
  const l = layout(t)
  const say = (i: number) => (BARE.test(t.columns[i]) ? String(r[i]) : `${t.columns[i]} ${r[i]}`)
  const late = t.columns.indexOf('Days overdue')
  if (late >= 0) return [blank(r[late]) ? 'Not late yet' : `${r[late]} ${r[late] === 1 ? 'day' : 'days'} late`]
  if (l.line.length) {
    // A count of none is still a fact here.
    const parts = l.line.filter((i) => r[i] === 0 || !blank(r[i])).map(say)
    return l.stacked || !parts.length ? parts : [parts.join(' · ')]
  }
  const j = l.rest.find((x) => !blank(r[x]))
  return j === undefined ? [] : [say(j)]
}

/** Where the full page for each kind of record is. */
const to = (path: string, label: string) => ({ to: `/owner/${path}`, label: `Open ${label}` })
const members = to('members', 'members')
const payments = to('payments', 'payments')
const attendance = to('attendance', 'attendance')
const reports = to('reports', 'reports')
const team = to('team', 'team')
const equipment = to('equipment', 'equipment')
const complaints = to('complaints', 'complaints')
const trainers = to('trainers', 'trainers')
export const PAGE: Record<string, { to: string; label: string }> = {
  dues: to('dues', 'dues'), expiring: to('dues', 'renewals'), payments,
  members, member: members, inactive: to('messages', 'messages'),
  hours: attendance, visits: attendance, overview: reports,
  complaints, equipment, expenses: to('expenses', 'expenses'),
  registrations: to('registrations', 'registrations'), staff: team, trainers: team,
  birthdays: members, health: members, 'person-health': members, 'person-plans': members, 'person-freezes': members, 'person-yoga': members,
  'person-payments': payments, 'payment-methods': payments, refunds: payments, 'money-monthly': payments, 'person-bills': to('bills', 'bills'),
  'person-visits': attendance, 'usual-times': attendance, 'inside-now': attendance, 'expected-arrivals': attendance, 'daily-visits': attendance,
  'person-complaints': complaints, 'complaints-all': complaints, appointments: trainers, 'person-appointments': trainers,
  plans: to('plans', 'plans'), 'membership-movement': reports, retention: reports, admissions: to('registrations', 'registrations'),
  groups: to('groups', 'groups'), closures: to('closures', 'holidays'), 'yoga-weekend': to('dashboard', 'overview'),
  team, 'staff-days': team, 'staff-shifts': team, 'salary-paid': team,
  'equipment-list': equipment, 'equipment-costs': equipment, posts: to('community', 'community'),
  devices: to('devices', 'fingerprint readers'), 'activity-log': to('change-log', 'change log'),
}
