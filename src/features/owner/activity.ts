import { formatINR } from '@/lib/format'
import type { Database } from '@/lib/supabase/database.types'

type Row = Database['public']['Functions']['owner_activity_log']['Returns'][number]
// The names can be missing: the generated type does not say so.
export type Entry = Pick<Row, 'action' | 'metadata'> & { actor_name: string | null; target_name: string | null }

type Say = (t: { /** The person or thing, or a word for it. */ who: string; name: string | null; money: string; /** An expense's type. */ category: string; /** How often it repeats; older entries do not say. */ every: string }) => string

const person = (words: string): Say => ({ who }) => words.replace('{}', who)
const thing = (verb: string, noun: string): Say => ({ name }) => `${verb} ${noun}${name ? ` "${name}"` : ''}`
/** A workout can be saved before it has a client. */
const workout = (verb: string): Say => ({ who, name }) => (who !== 'someone' ? `${verb} a workout for ${who}` : `${verb} the workout${name ? ` "${name}"` : ''}`)
const plain = (words: string): Say => () => words

/** What each action reads as after the actor's name. No ids, paths or raw values. */
export const ACTIONS: Record<string, Say> = {
  PASSWORD_TEMP_SET: person('set a new password for {}'),
  own_password_changed: plain('changed their password'),
  STAFF_ACCOUNT_CREATED: person('added a staff login for {}'),
  account_created: person('added an account for {}'),
  role_added: person('gave {} another role'),
  role_changed: person('changed the access of {}'),
  role_removed: person('removed a role from {}'),
  registration_approved: person('approved the sign-up of {}'),
  registration_rejected: person('rejected the sign-up of {}'),
  invitation_created: plain('made a sign-up link'),
  member_details_updated: person('changed the details of {}'),
  own_details_updated: plain('changed their own details'),
  member_photo_updated: person('changed the photo of {}'),
  staff_photo_updated: person('changed the photo of {}'),
  member_gender_address_updated: person('changed the gender or address of {}'),
  own_gender_address_updated: plain('changed their gender or address'),
  gender_corrected: person('corrected the gender of {}'),
  member_blocked: person('blocked {}'),
  member_unblocked: person('unblocked {}'),
  member_archived: person('deleted the member {}'),
  member_restored: person('restored the member {}'),
  measurement_logged: person('recorded measurements for {}'),
  share_transformation_set: plain('changed progress sharing'),

  membership_sold: person('sold a plan to {}'),
  membership_renewed: person('renewed the plan of {}'),
  membership_frozen: person('froze the plan of {}'),
  membership_unfrozen: person('unfroze the plan of {}'),
  membership_cancelled: person('cancelled the plan of {}'),
  invoice_created: person('made a bill for {}'),
  invoice_payment_recorded: ({ who, money }) => `took ${money || 'a payment'} from ${who}`,
  invoice_edited: person('edited a bill for {}'),
  invoice_voided: person('voided a bill for {}'),
  invoice_reopened: person('reopened a bill for {}'),
  refund_initiated: ({ money }) => `started a refund${money ? ` of ${money}` : ''}`,
  refund_verified: ({ money }) => `closed a refund${money ? ` of ${money}` : ''}`,
  salary_paid: ({ who, money }) => `paid ${money ? `${money} salary` : 'salary'} to ${who}`,
  salary_payment_undone: person('undid a salary payment to {}'),
  expense_added: ({ name, money }) => `added an expense${name ? ` for ${name}` : ''}${money ? `, ${money}` : ''}`,
  expense_updated: thing('changed', 'the expense'),
  expense_deleted: thing('deleted', 'the expense'),
  recurring_expense_set: ({ category, money, every }) => `set ${category ? `the expense "${category}"` : 'an expense'} to repeat every ${every === 'WEEK' ? 'week' : 'month'}${money ? `, ${money}` : ''}`,
  recurring_expense_stopped: ({ category }) => `stopped repeating ${category ? `the expense "${category}"` : 'an expense'}`,
  finance_target_set: plain('set the monthly goal'),

  trainer_assigned: person('gave {} a trainer'),
  trainer_unassigned: person('removed the trainer of {}'),
  trainer_margin_set: person('changed the share for {}'),
  trainer_client_fee_set: person('changed the training fee of {}'),
  sessions_scheduled: person('booked training sessions for {}'),

  complaint_status_changed: thing('updated', 'the complaint'),
  complaint_shared: thing('shared', 'the complaint'),
  complaint_share_declined: thing('did not share', 'the complaint'),
  complaint_deleted: thing('deleted', 'the complaint'),
  complaint_action_set: thing('wrote the action for', 'the complaint'),
  complaint_action_rated: thing('rated the action on', 'the complaint'),

  post_published: thing('published', 'the post'),
  post_approve: thing('approved', 'the post'),
  post_reject: thing('rejected', 'the post'),
  post_archive: thing('archived', 'the post'),
  post_deleted: thing('deleted', 'the post'),
  post_media_set: thing('changed the photo on', 'the post'),
  posts_auto_archived: plain('archived old posts'),
  message_added: thing('added', 'the message'),
  message_edited: thing('edited', 'the message'),
  message_deleted: thing('deleted', 'the message'),
  chat_opened: person('opened a chat with {}'),
  chat_retention: plain('removed old chat messages'),
  chat_logs_exported: plain('downloaded chat records'),

  equipment_cost_added: ({ name, money }) => `added ${money ? `a ${money} cost` : 'a cost'}${name ? ` for ${name}` : ' for a machine'}`,
  equipment_cost_updated: thing('changed a cost for', 'the machine'),
  equipment_cost_deleted: thing('deleted a cost for', 'the machine'),
  equipment_repair_cost_set: thing('set the repair cost for', 'the problem'),
  gym_capacity_set: plain('changed how many people the gym holds'),

  device_registered: thing('added', 'the reader'),
  device_status_changed: thing('changed the state of', 'the reader'),
  device_mapping_set: person('linked a fingerprint for {}'),
  device_mapping_revoked: person('removed a fingerprint of {}'),
  device_multiple_entries_set: plain('changed the multiple entry setting'),
  membership_enforcement_set: plain('changed whether entry needs a plan'),
  fingerprint_linked: person('saved a fingerprint for {}'),
  fingerprint_enrollment_queued: person('queued a fingerprint for {}'),
  fingerprint_enrollment_cancelled: plain('cancelled a waiting fingerprint'),
  fingerprint_enrollment_moved: plain('reordered the fingerprint queue'),
  fingerprint_no_free_id: plain('found no free fingerprint number'),
  fingerprint_id_recycled: plain('reused an old fingerprint number'),
  sessions_auto_closed: plain('closed visits left open'),

  plan_added: thing('added', 'the plan'),
  plan_changed: thing('changed', 'the plan'),
  plan_deleted: thing('deleted', 'the plan'),
  service_added: thing('added', 'the service'),
  service_changed: thing('changed', 'the service'),
  service_deleted: thing('deleted', 'the service'),
  billing_settings_changed: plain('changed the bill settings'),
  gym_details_changed: plain('changed the gym details'),
  equipment_added: thing('added', 'the machine'),
  equipment_changed: thing('changed', 'the machine'),
  equipment_deleted: thing('deleted', 'the machine'),
  holiday_added: ({ name }) => `added a holiday${name ? ` on ${day(name)}` : ''}`,
  holiday_changed: ({ name }) => `changed the holiday${name ? ` on ${day(name)}` : ''}`,
  holiday_deleted: ({ name }) => `removed the holiday${name ? ` on ${day(name)}` : ''}`,
  group_added: thing('made', 'the group'),
  group_changed: thing('renamed', 'the group'),
  group_deleted: thing('deleted', 'the group'),
  group_people_changed: thing('changed who is in', 'the group'),
  pay_added: person('set the pay of {}'),
  pay_changed: person('changed the pay of {}'),
  pay_deleted: person('removed the pay of {}'),
  shifts_changed: person('changed the shifts of {}'),
  staff_day_added: person('corrected a day for {}'),
  staff_day_changed: person('corrected a day for {}'),
  staff_day_deleted: person('undid a corrected day for {}'),
  session_changed: person('changed a training session of {}'),
  workout_added: workout('wrote'),
  workout_changed: workout('changed'),
  workout_deleted: workout('deleted'),
}

const IST = { timeZone: 'Asia/Kolkata' } as const
const day = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { ...IST, day: 'numeric', month: 'short', year: 'numeric' })
const moment = (t: string) => new Date(t).toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const rupees = (v: string) => formatINR(Number(v))
const yes = (v: string) => (v === 'true' ? 'yes' : 'no')
const word = (v: string) => v.toLowerCase().replaceAll('_', ' ')
const clockTime = (v: string) => moment(`2000-01-01T${v}+05:30`).split(', ').pop()!
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const weekdays = (v: string) => (JSON.parse(v) as number[]).map((d) => DAYS[d % 7]).join(', ') || 'none'

/** What a changed column is called, and how its value reads. */
const FIELDS: Record<string, [label: string, read?: (v: string) => string]> = {
  name: ['Name'], title: ['Name'], price: ['Price', rupees], duration_days: ['Days'], kind: ['Type', word], is_active: ['On sale', yes], is_renewal: ['For renewals', yes],
  free_yoga_classes: ['Free yoga classes'], carry_over_yoga: ['Yoga classes carry over', yes], description: ['Description'],
  business_name: ['Business name'], billing_address: ['Bill address'], gstin: ['GST number'], invoice_prefix: ['Bill number start'], tax_label: ['Tax name'], tax_percent: ['Tax percent'],
  prices_include_tax: ['Prices include tax', yes], auto_renewal_invoices: ['Renewal bills by themselves', yes], renewal_invoice_days_before: ['Days before renewal'],
  auto_pt_invoices: ['Training bills by themselves', yes], invoice_header: ['Top text'], invoice_footer: ['Bottom text'],
  gym_name: ['Gym name'], address: ['Address'], city: ['City'], state: ['State'], postal_code: ['PIN code'], public_phone: ['Phone'], public_email: ['Email'], website_url: ['Website'],
  closed_weekdays: ['Closed on', weekdays], logo_path: ['Logo'], opens_at: ['Opens', clockTime], closes_at: ['Closes', clockTime],
  category: ['Category'], brand: ['Brand'], model: ['Model'], status: ['State', word], is_public: ['Shown to members', yes], public_description: ['Description'], image_path: ['Picture'],
  closed_on: ['Date', day], reason: ['Reason'],
  monthly_salary: ['Salary', rupees], cut_mode: ['Cut type', word], cut_percent: ['Cut percent'], flat_after_count: ['Cut after days'], grace_minutes: ['Grace minutes'],
  count_late: ['Late counts', yes], count_early: ['Early leaving counts', yes], count_short: ['Short days count', yes], count_absent: ['Absence counts', yes], absent_mode: ['Absence', word], counting_from: ['Counts from', day],
  check_in: ['In', moment], check_out: ['Out', moment], note: ['Note'], starts_at: ['Starts', moment], ends_at: ['Ends', moment], session_date: ['Date', moment], trainer_notes: ['Note'],
}
/** On a new thing only its price or salary is worth a line. */
const ON_ADDED = ['price', 'monthly_salary']

const metaOf = (e: Entry) => (e.metadata && typeof e.metadata === 'object' && !Array.isArray(e.metadata) ? e.metadata : {}) as Record<string, unknown>

/** The line under the sentence: a discount in full, or what changed. Empty when there is nothing to add. */
export function details(e: Entry) {
  const meta = metaOf(e)
  const discount = Number(meta.discount)
  if (discount > 0) {
    const final = Number(meta.amount ?? meta.total)
    const parts = `ull price ${formatINR(Number(meta.price))}, discount ${formatINR(discount)}`
    return final === 0 ? `Free. F${parts}` : `F${parts}, final ${formatINR(final)}`
  }
  const changed = e.action.endsWith('_changed')
  return Object.entries((meta.changes ?? {}) as Record<string, true | [string | null, string | null]>).flatMap(([col, v]) => {
    const field = FIELDS[col]
    if (!field || (!changed && !ON_ADDED.includes(col))) return []
    const [label, read = (x: string) => x] = field
    if (v === true) return [`${label} changed`]
    const [was, is] = v.map((x) => (x === null || x === '' ? null : read(x)))
    if (!changed) return is || was ? [`${label} ${is ?? was}`] : []
    return [was === null ? `${label} set to ${is}` : is === null ? `${label} removed` : `${label} ${was} to ${is}`]
  }).join('. ')
}

export function sentence(e: Entry) {
  const meta = metaOf(e)
  const named = e.target_name?.trim() || (typeof meta.name === 'string' ? meta.name.trim() : '')
  const amount = Number(meta.amount)
  const say = ACTIONS[e.action]
  const rest = say ? say({ who: e.target_name?.trim() || 'someone', name: named || null, money: amount > 0 ? formatINR(amount) : '', category: typeof meta.category === 'string' ? meta.category.trim() : '', every: typeof meta.every === 'string' ? meta.every : '' }) : 'made a change'
  return `${e.actor_name?.trim() || 'Someone'} ${rest}`
}
