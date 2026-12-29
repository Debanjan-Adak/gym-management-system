import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PAGES } from './knowledge.ts'
import { LOOKUPS, periodOf, rpc, RUN, today, type Ctx, type Filters, type Lookup, type Member } from './lookups.ts'
import { NO_DATA, sentence, UP_TO_TODAY } from './summaries.ts'
import { check } from './write.ts'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const ID = '33333333-3333-4333-8333-333333333333'
const later = (days: number) => new Date(Date.parse(`${today()}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const at = `${today()}T07:00:00+05:30`
const left = `${today()}T08:00:00+05:30`

const member = (user_id: string, full_name: string, more: Partial<Member> = {}): Member => ({ user_id, full_name, phone: '9000000000', email: 'a@b.in', date_of_birth: `1990-${today().slice(5, 7)}-05`, sub_status: 'ACTIVE', sub_plan: 'Monthly', sub_end: later(5), deleted_at: null, ...more })
const DIRECTORY = [member(A, 'Asha'), member(B, 'Ravi', { sub_status: 'EXPIRED', sub_plan: 'Yearly', sub_end: later(-5) })]

const money = { amount: 500, payment_method: 'CASH', status: 'SUCCESS', paid_at: at, created_at: at }
/** One row for every read, holding every column any lookup asks of it. */
const DATA: Record<string, object[]> = {
  staff_member_directory: DIRECTORY,
  profiles: [{ id: A, full_name: 'Asha', phone: '9000000000', email: 'a@b.in' }],
  user_roles: [{ user_id: A, role: 'TRAINER', status: 'ACTIVE', created_at: at }],
  attendance_sessions: [{ member_user_id: A, check_in: at, check_out: left, status: 'COMPLETED' }],
  payments: [{ id: ID, member_user_id: A, ...money }],
  payment_refunds: [{ payment_id: ID, amount: 100, status: 'SUCCESS', reason: 'twice', created_at: at }],
  invoices: [{ invoice_number: 'INV-1', issued_on: today(), due_on: today(), total: 900, amount_paid: 100, status: 'DUE' }],
  staff_dues: [{ member_user_id: A, member_name: 'Asha', member_phone: '9000000000', invoice_number: 'INV-1', due_on: today(), balance: 800, days_overdue: 2 }],
  subscriptions: [{ id: ID, plan_name_snapshot: 'Monthly', start_date: today(), end_date: later(30), status: 'ACTIVE', price_at_purchase: 1000, discount_amount: 0, final_amount: 1000, yoga_classes_left: 3 }],
  subscription_freezes: [{ subscription_id: ID, frozen_on: today(), scheduled_resume_on: later(7), resumed_on: null, days_frozen: 7, reason: 'travel' }],
  yoga_class_events: [{ delta: -1, reason: 'SUNDAY_ENTRY', note: null, created_at: at }],
  yoga_weekend: [{ class_date: later(2), closed: false, agenda: 'Breathing', coming: 4 }],
  trainer_clients: [{ trainer_user_id: A }],
  member_groups: [{ id: ID, name: 'Morning' }],
  member_group_members: [{ group_id: ID, member_user_id: A }],
  member_health_profiles: [{ user_id: A, medical_conditions: ['ASTHMA'], medical_other: null, allergies: null, medication: 'inhaler', previous_surgery: null, injury_history: null, joint_pain: null, exercise_restrictions: null, under_medical_supervision: false, medical_clearance: true }],
  complaints: [{ title: 'Fan', category: 'FACILITY', priority: 'LOW', status: 'SUBMITTED', created_by: A, created_at: at, resolved_at: null, action_taken: null, satisfaction_rating: null }],
  equipment_issues: [{ title: 'Belt', priority: 'HIGH', status: 'OPEN', created_at: at, equipment: { name: 'Treadmill' } }],
  equipment: [{ name: 'Treadmill', category: 'Cardio', brand: 'X', model: 'Y', status: 'AVAILABLE' }],
  registration_requests: [{ full_name: 'New', phone: '9111111111', email: null, registration_type: 'MEMBER', status: 'PENDING_REVIEW', submitted_at: at }],
  membership_plans: [{ name: 'Monthly', kind: 'GYM', duration_days: 30, price: 1000, is_active: true, free_yoga_classes: 0 }],
  service_plans: [{ name: 'PT', kind: 'PERSONAL_TRAINING', duration_days: null, price: 3000, is_active: true }],
  training_appointments: [{ starts_at: at, ends_at: left, status: 'SCHEDULED', member_user_id: A, trainer_user_id: A }],
  gym_settings: [{ max_capacity: 40 }],
  occupancy_state: [{ current_occupancy: 1 }],
  gym_closures: [{ closed_on: later(3), reason: 'Holiday' }],
  gym_public_profile: [{ closed_weekdays: [7] }],
  staff_shifts: [{ user_id: A, weekday: 1, start_time: '06:00:00', end_time: '14:00:00', required_minutes: 480 }],
  staff_salary_payments: [{ user_id: A, month: today(), amount: 9000, payment_method: 'UPI', paid_on: today() }],
  gym_posts: [{ post_type: 'OFFER', audience: 'ALL', title: 'Deal', status: 'PUBLISHED', vote_count: 2, created_at: at, published_at: at, expires_at: null }],
  owner_finance_summary: [{ collected: 500, refunds: 100, equipment_expenses: 0, other_expenses: 50, net: 350, payments: 1 }],
  owner_gym_avg_visit: [{ avg_minutes: 60, visits_per_day: 1 }],
  owner_attendance_daily: [{ day: today(), visits: 1, members_visited: 1 }],
  member_arrivals: [{ weekday: 1, hour: 7, came: 1, went: 0 }],
  owner_trainer_stats: [{ display_name: 'Asha', active_clients: 1, clients_lapsed: 0, client_visits: 1, membership_revenue: 500, pt_fee_monthly: 1000, owner_cut: 200 }],
  owner_staff_payroll: [{ user_id: A, monthly_salary: 9000, late_days: 1, absent_days: 0, total_cut: 0, net_pay: 9000 }],
  owner_expense_list: [{ source: 'EQUIPMENT_COST', category: 'Repair', amount: 50, incurred_on: today(), note: null, equipment_name: 'Treadmill' }],
  owner_finance_monthly: [{ month: `${today().slice(0, 7)}-01`, collected: 500, refunds: 0, expenses: 50, net: 450, target: null }],
  staff_financial_summary: [{ payment_method: 'CASH', payments: 1, collected: 500, refunded: 0, net: 500 }],
  owner_membership_movement: [{ bucket: `${today().slice(0, 7)}-01`, new_members: 1, renewals: 0, ended: 0, churned: 0, churn_rate: null }],
  owner_retention: [{ month: `${today().slice(0, 7)}-01`, active_start: 1, active_end: 1, retained: 1, retention_rate: 100 }],
  owner_admissions: [{ bucket: `${today().slice(0, 7)}-01`, registrations: 1, approved: 1, first_memberships: 1 }],
  member_timings: [{ member_user_id: A, full_name: 'Asha', visits: 3, usual_in: 420, usual_out: 480, usual_stay: 60 }],
  expected_arrivals: [{ hour_start: at, planned_count: 3 }],
  owner_staff_days: [{ user_id: A, work_date: today(), scheduled: true, state: 'ABSENT', is_late: false, is_early: false, late_minutes: 0, worked_minutes: null, override_note: null }],
  list_devices: [{ device_name: 'Door', status: 'ACTIVE', last_heartbeat_at: at }],
  owner_activity_log: [{ created_at: new Date().toISOString(), actor_name: 'Owner', action: 'expense_added', target_name: 'Rent' }],
}

type Call = { source: string; rpc: boolean; args?: unknown; steps: [string, unknown[]][] }
function stub(data: Record<string, object[]> = DATA, failing = '') {
  const calls: Call[] = []
  const start = (source: string, isRpc: boolean, args?: unknown) => {
    const call: Call = { source, rpc: isRpc, args, steps: [] }
    calls.push(call)
    const result = () => (source === failing ? { data: null, error: { message: 'boom' } } : { data: data[source] ?? [], error: null })
    const chain: unknown = new Proxy({}, {
      get: (_, key) => (key === 'then' ? (ok: (v: unknown) => void) => ok(result()) : (...a: unknown[]) => { call.steps.push([String(key), a]); return chain }),
    })
    return chain
  }
  const db = { from: (t: string) => start(t, false), rpc: (f: string, args?: unknown) => start(f, true, args) }
  const ctx: Ctx = { db: db as unknown as Ctx['db'], p: periodOf('', ''), dir: async () => rpc<Member>(ctx.db, 'staff_member_directory') }
  return { ctx, calls }
}
const get = (id: string) => LOOKUPS.find((l) => l.id === id)!
const filtersFor = (l: Lookup): Filters => (l.id.startsWith('person') ? { person: A } : {})
const run = (id: string, f: Filters = {}, data = DATA, period = '') => {
  const s = stub(data)
  s.ctx.p = periodOf(period, '')
  return get(id).run(s.ctx, { ...filtersFor(get(id)), ...f })
}
const only = (name: string, more: Record<string, object[]> = {}) => ({ [name]: DATA[name], ...more })

describe('every lookup', () => {
  it.each(LOOKUPS)('$id answers from rows without showing an id', async (l) => {
    const own: Record<string, Partial<Member>> = { 'members-frozen': { sub_status: 'FROZEN' }, inactive: {} }
    const data = l.id in own ? { ...DATA, staff_member_directory: [...DIRECTORY, member(B, 'Meera', own[l.id])], attendance_sessions: [] } : DATA
    const t = await run(l.id, {}, data)
    expect(t.total).toBeGreaterThan(0)
    expect(t.rows[0]).toHaveLength(t.columns.length)
    expect(JSON.stringify([t.title, t.rows, t.facts ?? {}])).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/)
    const said = sentence(l.id, t, 'the last 30 days')
    expect(said).not.toBe(NO_DATA)
    expect(said).not.toMatch(/undefined|NaN/)
  })

  it.each(LOOKUPS)('$id says something true when there is nothing', async (l) => {
    // A person lookup still needs the person to exist.
    const data: Record<string, object[]> = l.id.startsWith('person') ? only('staff_member_directory', only('profiles', only('user_roles'))) : {}
    const t = await run(l.id, {}, data)
    const said = sentence(l.id, t, 'the last 30 days')
    expect(said).not.toBe(NO_DATA)
    expect(said).not.toMatch(/undefined|NaN/)
  })

  it.each(LOOKUPS)('$id throws when any one of its reads fails', async (l) => {
    const first = stub()
    await l.run(first.ctx, filtersFor(l))
    for (const source of new Set(first.calls.map((c) => c.source))) {
      const s = stub(DATA, source)
      await expect(l.run(s.ctx, filtersFor(l)), source).rejects.toThrow('boom')
    }
  })
})

describe('the list itself', () => {
  it('has unique ids, known pages, and keeps health away from the AI', () => {
    expect(new Set(LOOKUPS.map((l) => l.id)).size).toBe(LOOKUPS.length)
    for (const l of LOOKUPS) expect(PAGES[l.page], l.id).toBeTruthy()
    expect(LOOKUPS.filter((l) => !l.ai).map((l) => l.id)).toEqual(['health', 'person-health'])
    expect(Object.keys(RUN)).toEqual(LOOKUPS.map((l) => l.id))
  })
  it('marks every phone and email column private', async () => {
    for (const l of LOOKUPS) {
      const t = await run(l.id)
      expect(t.columns.filter((c) => /phone|email/i.test(c)), l.id).toEqual((l.privateColumns ?? []).filter((c) => c !== 'Days left'))
    }
  })
  it('marks as looking ahead only the lookups that can', () => {
    expect(LOOKUPS.filter((l) => l.forward).map((l) => l.id).sort()).toEqual(['appointments', 'closures', 'expiring', 'person-appointments'])
  })
  it('refuses a person lookup with no person, before reading anything', async () => {
    for (const l of LOOKUPS.filter((x) => x.id.startsWith('person'))) {
      const s = stub()
      await expect(l.run(s.ctx, {})).rejects.toMatchObject({ code: 'person' })
      expect(s.calls).toEqual([])
    }
  })
  it('says so when the person does not exist', async () => {
    const t = await run('person-bills', {}, {})
    expect(sentence('person-bills', t, 'today')).toBe('I found no such person.')
  })
})

describe('filters', () => {
  it('narrows by status, plan and search, and counts before the limit', async () => {
    expect((await run('members', { status: 'expired' })).rows.map((r) => r[0])).toEqual(['Ravi'])
    expect((await run('members', { plan: 'monthly' })).rows.map((r) => r[0])).toEqual(['Asha'])
    expect((await run('members', { search: 'rav' })).total).toBe(1)
    const cut = await run('members', { limit: 1 })
    expect([cut.rows.length, cut.total, cut.title]).toEqual([1, 2, 'Members (2)'])
    expect(sentence('members', cut, 'today')).toBe('Showing 1 of 2 matching records.')
  })
  it('gives an empty, clearly titled result for an unknown value', async () => {
    for (const f of [{ status: 'DROP' }, { plan: 'x),(1' }]) {
      const t = await run('members', f)
      expect(t.total).toBe(0)
      expect(t.title).toMatch(/status|plan/)
      expect(sentence('members', t, 'today')).not.toBe('There are no members yet.')
    }
    expect((await run('expenses', { category: 'nothing' })).total).toBe(0)
  })
  it('never says nobody owes when a search simply found nothing', async () => {
    expect(sentence('dues', await run('dues', { search: 'zzz' }), 'today')).toBe('Nothing matches that.')
  })
  it('sorts, and keeps the limit between 1 and 200', async () => {
    expect((await run('members', { sort: 'newest' })).rows[0][0]).toBe('Asha')
    expect((await run('members', { sort: 'oldest' })).rows[0][0]).toBe('Ravi')
    expect((await run('members', { limit: -4 })).rows).toHaveLength(1)
    const many = { staff_member_directory: Array.from({ length: 300 }, (_, i) => member(String(i), `M${i}`)) }
    expect((await run('members', { limit: 9999 }, many)).rows).toHaveLength(200)
    expect((await run('members', {}, many)).rows).toHaveLength(300)
  })
  it('ignores a filter the lookup does not list', async () => {
    expect((await run('birthdays', { status: 'nonsense', plan: 'x' })).total).toBe(2)
  })
  it('passes a person as a plain equals, never as filter text', async () => {
    const s = stub()
    await get('person-payments').run(s.ctx, { person: 'x,role.eq.OWNER' })
    const steps = s.calls.filter((c) => c.source === 'payments').flatMap((c) => c.steps)
    expect(steps).toContainEqual(['eq', ['member_user_id', 'x,role.eq.OWNER']])
    expect(steps.map((x) => x[0])).not.toContain('or')
  })
  it('counts facts over all rows, not the limited ones', async () => {
    const two = { ...DATA, staff_dues: [...DATA.staff_dues, ...DATA.staff_dues] }
    const t = await run('dues', { limit: 1 }, two)
    expect([t.rows.length, t.total, t.sum, t.facts?.Unpaid]).toEqual([1, 2, 1600, '₹1,600'])
  })
  it('does not count trainers for a stretch that has ended', async () => {
    const t = await run('trainers', {}, DATA, 'last month')
    expect(sentence('trainers', t, 'last month')).toBe(UP_TO_TODAY)
  })
  it('never calls refunds none when it only cannot see them', async () => {
    const t = await run('refunds', {}, { ...DATA, payment_refunds: [] })
    expect(sentence('refunds', t, 'today')).toBe('₹100 was refunded the last 30 days, but I could not see the single refunds.')
  })
})

describe('dates', () => {
  const ahead = (from: number, to: number) => ({ from: later(from), to: later(to), days: to - from + 1, label: 'those dates' })
  it('shows the next 30 days of endings unless other dates are asked for', async () => {
    expect((await run('expiring')).title).toBe('Memberships ending in the next 30 days (1)')
    const s = stub()
    s.ctx.p = ahead(20, 50)
    const t = await get('expiring').run(s.ctx, {})
    expect(t.total).toBe(0)
    expect(sentence('expiring', t, 'those dates')).toMatch(/^No plan ends from .+ to .+\.$/)
  })
  it('reads holidays up to a date ahead', async () => {
    const s = stub()
    s.ctx.p = ahead(1, 40)
    await get('closures').run(s.ctx, {})
    const steps = s.calls.find((c) => c.source === 'gym_closures')!.steps
    expect(steps).toContainEqual(['gte', ['closed_on', later(1)]])
    expect(steps).toContainEqual(['lte', ['closed_on', later(40)]])
  })
  it('keeps booked sessions unless one day was asked for', async () => {
    const booked = { ...DATA, training_appointments: [{ starts_at: `${later(9)}T07:00:00+05:30`, status: 'SCHEDULED', member_user_id: A, trainer_user_id: A }] }
    expect((await run('appointments', {}, booked)).total).toBe(1)
    expect((await run('appointments', {}, booked, 'today')).total).toBe(0)
  })
  it('never reads more than two years', async () => {
    const s = stub()
    s.ctx.p = { from: '2000-01-01', to: today(), days: 9999, label: 'ever' }
    await get('daily-visits').run(s.ctx, {})
    const { p_from, p_to } = s.calls[0].args as { p_from: string; p_to: string }
    expect((Date.parse(p_to) - Date.parse(p_from)) / 86_400_000).toBe(729)
  })
  it('asks for staff days two months at a time', async () => {
    const s = stub()
    s.ctx.p = periodOf('last year', '')
    await get('staff-days').run(s.ctx, {})
    expect(s.calls.filter((c) => c.source === 'owner_staff_days').length).toBe(6)
  })
})

describe('what the source may touch', () => {
  const source = readFileSync(new URL('./lookups.ts', import.meta.url), 'utf8')
  const found = (re: RegExp) => [...source.matchAll(re)].map((m) => m[1])
  const tables = found(/\.from\("([^"]*)"\)/g)
  const functions = found(/rpc(?:<[^(]*>)?\([\w.]+, "([^"]+)"/g)
  const columns = [...found(/\.select\("([^"]*)"\)/g), ...found(/const HEALTH = "([^"]+)"/g), ...found(/, "([a-z_]+(?:, [a-z_]+)+)"\)/g)].join(', ')

  it('reads no private table and no private column', () => {
    expect(tables.length).toBeGreaterThan(20)
    for (const t of tables) expect(t).not.toMatch(/body_measurements|nutrition|foods|workout|exercise|messages|conversation|audit_logs|ai_generation|invitation|enrollment|reservation|device_member|mappings|^devices$/)
    expect(columns).not.toMatch(/address|credential|token|idempotency|provider_reference|form_data|fingerprint|template|metadata|satisfaction_note|trainer_notes|weight_kg|target_weight|_cm\b/)
    expect(source).not.toMatch(/select\(\s*["'`]\*|\.select\(\s*\)/)
  })
  it('only reads: no writes, and only these database functions', () => {
    expect(source).not.toMatch(/\.(insert|update|upsert|delete)\(|\.or\(|\.filter\(`|SERVICE_ROLE/)
    const stable = ['staff_member_directory', 'staff_dues', 'owner_finance_summary', 'owner_gym_avg_visit', 'owner_attendance_daily', 'member_arrivals', 'owner_trainer_stats', 'owner_staff_payroll', 'owner_expense_list', 'owner_finance_monthly', 'staff_financial_summary', 'owner_membership_movement', 'owner_retention', 'owner_admissions', 'member_timings', 'expected_arrivals', 'yoga_weekend', 'owner_staff_days', 'list_devices', 'owner_activity_log']
    expect([...new Set(functions)].sort()).toEqual(stable.sort())
  })
  it('never asks the change log or the readers for more than it shows', async () => {
    for (const id of ['activity-log', 'devices']) {
      const s = stub()
      await get(id).run(s.ctx, {})
      const chosen = s.calls[0].steps.find((x) => x[0] === 'select')![1][0]
      expect(chosen).not.toMatch(/metadata|_id|identifier|sequence/)
    }
  })
})

// What a writer would naturally say from these rows has to pass the check, or the owner only ever sees the code sentence.
describe('natural replies to the usual questions', () => {
  const data = { ...DATA, staff_member_directory: [member(A, 'Asha Rao'), member(B, 'Ravi Kumar', { sub_status: 'EXPIRED', sub_plan: 'Yearly', sub_end: later(-5) })],
    staff_dues: [{ member_user_id: A, member_name: 'Asha Rao', member_phone: '9000000000', invoice_number: 'INV-1', due_on: today(), balance: 800, days_overdue: 2 }],
    profiles: [{ id: A, full_name: 'Asha Rao', phone: '9000000000', email: 'a@b.in' }] }
  const on = (days: number) => new Date(Date.parse(`${later(days)}T00:00:00Z`)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const CASES: [string, string, string, Record<string, object[]>?][] = [
    ['dues', 'who owes money', 'Asha Rao owes ₹800.'],
    ['dues', 'how much is pending', '1 member owes ₹800 in all.'],
    ['dues', 'who owes the most', 'Asha Rao has the largest unpaid balance, ₹800.'],
    ['payments', 'how much did we collect this month', '₹500 was collected from 1 payment in the last 30 days.'],
    ['visits', 'who came in the last 30 days', '1 member came in the last 30 days.'],
    ['visits', 'who visits the most', 'Asha Rao visited the most, with 1 visit.'],
    ['expiring', 'whose plan is ending soon', `Asha Rao's plan ends on ${on(5)}.`],
    ['members-active', 'how many active members', 'There is 1 active member.'],
    ['inactive', 'who stopped coming', '1 active member has not visited in the last 30 days.', { attendance_sessions: [] }],
    ['expenses', 'how much did we spend', '₹50 was spent in the last 30 days.'],
    ['expenses', 'biggest expense', 'The largest expense amount is ₹50 for Repair (Treadmill).'],
    ['hours', 'when is it busiest', 'The busiest hour is 7 am, with 1 arrival.'],
    ['complaints', 'any complaints', 'Asha Rao raised 1 open complaint.'],
    ['equipment', 'which machine is broken', 'The Treadmill has 1 open issue.'],
    ['registrations', 'who joined recently', '1 registration came in the last 30 days, from New.'],
    ['person', 'how much does asha owe', 'Asha Rao owes ₹800.'],
    ['person', "when does asha's plan end", `Asha Rao's plan ends on ${on(5)}.`],
    ['staff', 'how much salary to pay', '₹9,000 is to pay across 1 staff member this month.'],
    ['overview', 'how is the gym doing', '₹500 was collected and there were 1 visits in the last 30 days.'],
  ]
  it.each(CASES)('%s: %s', async (id, question, reply, more) => {
    const l = get(id)
    const t = await run(id, {}, { ...data, ...more })
    const source = { id, title: t.title, columns: t.columns, rows: t.rows, total: t.total, facts: t.facts, ai: l.ai, privateColumns: l.privateColumns, label: l.usesPeriod ? 'the last 30 days' : undefined, code: '' }
    expect(check(reply, [source], question)).toMatchObject({ ok: true })
  })
  it('does not let another name be called the top one', async () => {
    const two = { ...data, attendance_sessions: [...[1, 2].map(() => ({ member_user_id: A, check_in: at, check_out: left })), { member_user_id: B, check_in: at, check_out: left }] }
    const t = await run('visits', {}, two)
    const source = { id: 'visits', title: t.title, columns: t.columns, rows: t.rows, total: t.total, facts: t.facts, ai: true, code: '' }
    expect(check('Ravi Kumar visited the most.', [source], 'who visits the most').ok).toBe(false)
  })
})
