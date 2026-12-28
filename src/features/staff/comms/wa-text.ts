import { addDays, todayIst } from '@/features/owner/ist'
import { formatDate, formatINR } from '@/lib/format'
import { queryClient } from '@/lib/query-client'
import { bodyOf, fill, signed, templatesQuery, type Saved, type Values } from './templates'

/** The words already written when staff open a WhatsApp chat. They can still change them before sending. */

/** The gym's edited version of a ready-made message, once the templates have been read; null keeps the wording below. */
function own(key: string, values: Values) {
  const body = bodyOf(key, queryClient.getQueryData<Saved[]>(templatesQuery.queryKey))
  if (!body) return null
  const done = fill(body, values)
  return done.missing.length ? null : signed(done.text, values.gym ?? 'the gym')
}
const firstName = (name?: string | null) => name?.trim().split(/\s+/)[0]

const hi = (name?: string | null) => { const first = name?.trim().split(/\s+/)[0]; return first ? `Hi ${first}` : 'Hi' }

export const hello = (name: string | null | undefined, gym: string) => `${hi(name)}, this is ${gym}.`
export const inviteText = (url: string, trainer: boolean, lasts: string, gym: string) =>
  `Hi, ${trainer ? `apply to train at ${gym}` : `join ${gym}`} here: ${url}\nThe link works once, for ${lasts}.`
export const registrationText = (status: string, name: string, gym: string) =>
  status === 'APPROVED' ? `${hi(name)}, you are approved at ${gym}. Come to the front desk to save your fingerprint.`
  : status === 'PENDING_REVIEW' ? `${hi(name)}, ${gym} has your registration. We will write here once it is approved.`
  : hello(name, gym)
const planEnds = (daysLeft: number) => daysLeft < 0 ? 'has ended' : daysLeft === 0 ? 'ends today' : daysLeft === 1 ? 'ends tomorrow' : `ends in ${daysLeft} days`
const RENEW = 'Renew at the front desk to keep coming in.'
export const planText = (name: string | null | undefined, plan: string | null | undefined, daysLeft: number, gym: string) =>
  own(daysLeft < 0 ? 'expired' : 'ending', { name: firstName(name), plan, gym, end_date: formatDate(`${addDays(todayIst(), daysLeft)}T00:00:00+05:30`) })
  ?? `${hi(name)}, your ${plan ?? 'membership'} at ${gym} ${planEnds(daysLeft)}. ${RENEW}`
/** Added after a message about money, for a person whose plan is ending too. */
export const planToo = (plan: string | null | undefined, daysLeft: number) => ` Your ${plan ?? 'membership'} ${planEnds(daysLeft)} too. ${RENEW}`
export const dueText = (name: string | null | undefined, amount: number, bill: string, payBy: string, gym: string) =>
  own('due', { name: firstName(name), amount: formatINR(amount), gym })
  ?? `${hi(name)}, ${formatINR(amount)} is left to pay on bill ${bill} at ${gym}, due ${payBy}. You can pay at the front desk.`
export const paidText = (name: string | null | undefined, amount: number, day: string, gym: string) =>
  `${hi(name)}, ${gym} received your payment of ${formatINR(amount)} on ${day}. Thank you.`
export const complaintText = (name: string | null | undefined, title: string, status: string, gym: string) =>
  `${hi(name)}, this is ${gym} about your complaint "${title}". ${status === 'RESOLVED' ? 'We have fixed it. Tell us if it is still a problem.' : status === 'IN_PROGRESS' ? 'We are working on it.' : 'We have read it and will look into it.'}`
export const birthdayText = (name: string | null | undefined, gym: string) =>
  own('birthday', { name: firstName(name), gym }) ?? `Happy birthday${hi(name).slice(2)}. Have a great year ahead. From all of us at ${gym}.`
