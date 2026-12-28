/** The one short line under a notification's title: the fact that matters. The wording matched here is what the database
 *  functions write; a text that does not match gives its first sentence. */
const DAY = String.raw`\d{1,2} [A-Z][a-z]{2}`
const short = (day: string) => day.replace(/\b0(?=\d)/, '')
const time = (t: string) => t.replace(/^0/, '')
const rupees = (n: string) => `₹${Number(n).toLocaleString('en-IN', Number.isInteger(Number(n)) ? {} : { minimumFractionDigits: 2 })}`
const AMOUNT = String.raw`([\d.]+) INR`

type Rule = [type: string, find: RegExp, say: (m: RegExpMatchArray, title: string) => string]
const RULES: Rule[] = [
  ['chat_retention', new RegExp(`will be deleted on (${DAY})`), (m) => `Before ${short(m[1])}`],
  ['appointment', /^At (\d\d:\d\d [AP]M) on (.+)\.$/, (m) => {
    const [first, ...rest] = m[2].split(', ')
    return `${rest.length ? 'From ' : ''}${short(first)}, ${time(m[1])}`
  }],
  ['appointment', new RegExp(`([A-Z][a-z]{2} ${DAY}), (\\d\\d:\\d\\d [AP]M)`), (m) => `${short(m[1])}, ${time(m[2])}`],
  ['invoice', new RegExp(`^${AMOUNT} paid on bill .+?\\. Left to pay ${AMOUNT}`), (m) => `${rupees(m[1])} paid, ${rupees(m[2])} left`],
  ['invoice', new RegExp(`^${AMOUNT} paid on bill .+?\\. Fully paid`), (m) => `${rupees(m[1])}, fully paid`],
  ['invoice', new RegExp(`Left to pay ${AMOUNT} by (${DAY})`), (m) => `${rupees(m[1])} due by ${short(m[2])}`],
  ['invoice', new RegExp(`^Bill .+?: ${AMOUNT}\\. Pay at the front desk by (${DAY})`), (m) => `${rupees(m[1])} due by ${short(m[2])}`],
  ['invoice', new RegExp(`^Bill .+?: ${AMOUNT}\\.$`), (m) => rupees(m[1])],
  ['membership', new RegExp(`from (${DAY} \\d{4}) to (${DAY} \\d{4})`), (m, title) => (/scheduled/.test(title) ? `Starts ${short(m[1])}` : `Until ${short(m[2])}`)],
  ['renewal_reminder', new RegExp(`ends on (${DAY})`), (m) => `Ends ${short(m[1])}`],
  ['trainer', /under My trainer/, () => 'See them under My trainer'],
  ['complaint_action', /rate it/, () => 'Rate what was done'],
]

/** Same words, whatever the case and the closing full stop. */
export const sameText = (a: string, b: string) => a.trim().replace(/\.$/, '').toLowerCase() === b.trim().replace(/\.$/, '').toLowerCase()

export function noteLine(type: string | null, title: string, body: string | null): string | null {
  const text = body?.trim()
  if (!text) return null
  for (const [kind, find, say] of RULES) {
    const m = kind === type && text.match(find)
    if (m) return say(m, title)
  }
  const first = text.split(/(?<=[.!?])\s+|\n/)[0].replace(/\.$/, '')
  return sameText(first, title) ? null : first
}
