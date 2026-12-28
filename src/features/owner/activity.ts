import { formatINR } from '@/lib/format'
import type { Database } from '@/lib/supabase/database.types'

type Row = Database['public']['Functions']['owner_activity_log']['Returns'][number]
// The names can be missing: the generated type does not say so.
export type Entry = Pick<Row, 'action' | 'metadata'> & { actor_name: string | null; target_name: string | null }

type Say = (t: { /** The person or thing, or a word for it. */ who: string; name: string | null; money: string }) => string

const person = (words: string): Say => ({ who }) => words.replace('{}', who)
const thing = (verb: string, noun: string): Say => ({ name }) => `${verb} ${noun}${name ? ` "${name}"` : ''}`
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
}

export function sentence(e: Entry) {
  const meta = (e.metadata && typeof e.metadata === 'object' && !Array.isArray(e.metadata) ? e.metadata : {}) as Record<string, unknown>
  const amount = Number(meta.amount)
  const say = ACTIONS[e.action]
  const rest = say ? say({ who: e.target_name?.trim() || 'someone', name: e.target_name?.trim() || null, money: amount > 0 ? formatINR(amount) : '' }) : 'made a change'
  return `${e.actor_name?.trim() || 'Someone'} ${rest}`
}
