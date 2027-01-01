import { useQuery } from '@tanstack/react-query'
import { queryClient } from '@/lib/query-client'
import { supabase } from '@/lib/supabase/client'

// The ready-made WhatsApp messages. The original words live here; the owner or front desk can replace any of them, and add
// their own, in message_templates (a row with `key` replaces the built-in of that key).

export type Audience = 'ending' | 'expired' | 'inactive' | 'active' | 'owing' | 'birthday'
export type Kind = 'REMINDER' | 'WISH' | 'WELCOME' | 'BILL'
export type Builtin = { key: string; label: string; kind: Kind; audience: Audience; body: string }

const wish = (key: string, label: string, body: string): Builtin => ({ key, label: `${label} wish`, kind: 'WISH', audience: 'active', body: `${body} – {gym}` })

export const REMINDERS: Builtin[] = [
  { key: 'ending', label: 'Plan ending soon', kind: 'REMINDER', audience: 'ending', body: 'Hi {name}, your membership at {gym} ends on {end_date}. Renew at the front desk to keep training.' },
  { key: 'expired', label: 'Plan expired', kind: 'REMINDER', audience: 'expired', body: 'Hi {name}, your membership at {gym} ended on {end_date}. Come by the front desk to renew.' },
  { key: 'due', label: 'Payment due', kind: 'REMINDER', audience: 'owing', body: 'Hi {name}, {amount} is left to pay at {gym}. You can pay at the front desk.' },
  { key: 'birthday', label: 'Birthday', kind: 'REMINDER', audience: 'birthday', body: 'Happy birthday, {name}. Have a great year ahead. From all of us at {gym}.' },
  { key: 'miss-you', label: 'We miss you', kind: 'REMINDER', audience: 'inactive', body: 'Hi {name}, we have not seen you in a while at {gym}. Come back and train with us.' },
]

export const WISHES: Builtin[] = [
  wish('new-year', 'New Year', 'Happy New Year, {name}! Wishing you a strong, healthy year ahead. See you at the gym.'),
  wish('makar-sankranti', 'Makar Sankranti / Pongal / Lohri', 'Happy Makar Sankranti, Pongal and Lohri, {name}! Wishing you a harvest of good health and happiness.'),
  wish('republic-day', 'Republic Day', 'Happy Republic Day, {name}! Strong citizens, strong nation.'),
  wish('holi', 'Holi', 'Happy Holi, {name}! May your year be as bright as the colours today. Enjoy, and see you back at the gym.'),
  wish('eid', 'Eid', 'Eid Mubarak, {name}! Wishing you and your family peace, joy and good health.'),
  wish('independence-day', 'Independence Day', 'Happy Independence Day, {name}! Here is to freedom, fitness and a healthy India.'),
  wish('raksha-bandhan', 'Raksha Bandhan', 'Happy Raksha Bandhan, {name}! Wishing you and your loved ones a happy, healthy day.'),
  wish('ganesh-chaturthi', 'Ganesh Chaturthi', 'Happy Ganesh Chaturthi, {name}! May Bappa remove every obstacle on your way.'),
  wish('onam', 'Onam', 'Happy Onam, {name}! Wishing you a season of joy, good food and good health.'),
  wish('navratri', 'Navratri / Durga Puja / Dussehra', 'Happy Navratri, Durga Puja and Dussehra, {name}! Wishing you strength and good health this festive season.'),
  wish('diwali', 'Diwali', 'Happy Diwali, {name}! Wishing you light, health and happiness. Enjoy the sweets, we will see you after the festival.'),
  wish('gurpurab', 'Guru Nanak Jayanti', 'Happy Gurpurab, {name}! Wishing you peace, health and happiness.'),
  wish('christmas', 'Christmas', 'Merry Christmas, {name}! Wishing you a joyful, healthy holiday season.'),
]

/** The words code adds to (welcome card, login details, bill lines). */
export const WELCOME: Builtin = { key: 'welcome', label: 'Welcome', kind: 'WELCOME', audience: 'active', body: 'Hi {name}, welcome to {gym}. We are glad to have you with us.' }
export const BILL: Builtin = { key: 'bill', label: 'Bill', kind: 'BILL', audience: 'owing', body: 'Hi {name}, here is your bill from {gym}.' }

export const BUILTINS = [...REMINDERS, ...WISHES, WELCOME, BILL]

export const PLACEHOLDERS = ['name', 'plan', 'end_date', 'amount', 'gym'] as const
export type Placeholder = (typeof PLACEHOLDERS)[number]
export type Values = Partial<Record<Placeholder, string | null>>
export const MAX_BODY = 1000

/** The gym's name for anything sent: the business name on bills, else the public profile's. */
export const gymName = (business?: string | null, profile?: string | null) => business?.trim() || profile?.trim() || 'the gym'
/** Every message carries the gym's name, also one whose wording left it out. */
export const signed = (text: string, gym: string) => (text.includes(gym) ? text : `${text}\n– ${gym}`)

const known = (p: string): p is Placeholder => (PLACEHOLDERS as readonly string[]).includes(p)

/** The message for one person. `missing` names what this person has no value for, so it is not sent with a hole in it. */
export function fill(body: string, values: Values) {
  const missing: Placeholder[] = []
  const stand: Values = { name: 'there', plan: 'membership', gym: 'the gym' }
  const text = body.replace(/\{(\w+)\}/g, (all, p: string) => {
    if (!known(p)) return all
    const v = values[p]?.trim() || stand[p]
    if (v) return v
    if (!missing.includes(p)) missing.push(p)
    return ''
  })
  return { text, missing }
}

/** The words for a WhatsApp group, or null when the message is about one person: a plan, an amount or a birthday must
 *  never reach a group. */
export function groupText(item: { audience: Audience | 'any'; body: string }, gym: string) {
  if ((item.audience !== 'active' && item.audience !== 'any') || /\{(plan|end_date|amount)\}/.test(item.body)) return null
  return signed(fill(item.body, { name: 'everyone', gym }).text, gym)
}

/** Why a message cannot be saved, or null. */
export function bodyError(body: string) {
  if (!body.trim()) return 'Write the message first.'
  if (body.length > MAX_BODY) return `Keep it to ${MAX_BODY} characters.`
  const unknown = body.match(/\{[^{}]*\}/g)?.find((m) => !known(m.slice(1, -1)))
  return unknown ? `${unknown} is not one of the fields below.` : null
}

export type Saved = { id: string; name: string; body: string; kind: string; key: string | null }

export const templatesQuery = {
  queryKey: ['staff', 'templates'] as const,
  queryFn: async () => {
    const { data, error } = await supabase.from('message_templates').select('*').order('name')
    if (error) throw error
    return data as Saved[]
  },
}
export const useTemplates = () => useQuery(templatesQuery)

/** The owner's words for a built-in message, or the original. */
export const bodyOf = (key: string, saved: Saved[] | undefined) => saved?.find((r) => r.key === key)?.body
export const savedBody = (key: string) => bodyOf(key, queryClient.getQueryData<Saved[]>(templatesQuery.queryKey)) ?? BUILTINS.find((b) => b.key === key)!.body

export async function saveTemplate(row: { id?: string; key: string | null; name: string; kind: string; body: string }) {
  const { id, ...values } = row
  const table = supabase.from('message_templates')
  const { error } = id ? await table.update(values).eq('id', id) : await table.insert(values)
  if (error) throw error
}

export async function deleteTemplate(id: string) {
  const { error } = await supabase.from('message_templates').delete().eq('id', id)
  if (error) throw error
}

/** The login details. Code writes these lines, under the welcome message; they are never part of a saved template. */
export const loginLines = (appLink: string, email: string, password: string) =>
  `App: ${appLink}\nEmail: ${email}\nTemporary password: ${password}\nYou will choose your own password when you first sign in.`
