// Every word a phone can show, in one place. Lock screens are read by others: no money, no weight, no health answers,
// no complaint text, and no other member's name to a member. Titles up to 35 characters, bodies up to 80.

export type Data = {
  n?: number | string; starts_at?: string; end_date?: string; name?: string; at?: string; streak?: number; left?: number
  diet?: string | null; rank?: number; up?: number; place?: number; yoga?: boolean; visits?: number; payments?: number
}
export type Message = { title: string; body: string }

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const IST = 5.5 * 3_600_000

const clock = (h: number, m: number) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`
const ist = (iso: string) => new Date(Date.parse(iso) + IST)
const timeOf = (iso: string) => clock(ist(iso).getUTCHours(), ist(iso).getUTCMinutes())
const dayOf = (d: Date) => `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
const when = (iso: string) => `${dayOf(ist(iso))}, ${timeOf(iso)}`

export const ordinal = (n: number) =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`

/** A first name, kept short enough for a title. */
const short = (name: string | undefined, other: string) => {
  const n = (name ?? '').trim()
  return !n ? other : n.length > 14 ? `${n.slice(0, 13)}…` : n
}
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const pick = <T>(list: T[], seq: number) => list[seq % list.length]

/** Only what the person's diet allows; unknown, only what suits everyone. */
const FOODS: Record<string, string> = { VEGAN: 'Dal, soya or tofu', VEG: 'Curd, paneer or dal', EGG: 'Curd, eggs or dal', NON_VEG: 'Eggs, chicken or dal' }
const foods = (diet: string | null | undefined) => FOODS[diet ?? ''] ?? 'Dal, chana or rajma'

function nudge(event: string, d: Data, seq: number): Message | null {
  switch (event) {
    case 'coming': {
      const [h, m] = (d.at ?? '00:00').split(':').map(Number)
      const t = clock(h, m)
      const list: Message[] = [
        { title: 'Are you coming today?', body: `Your usual slot is ${t}. Tap to say yes.` },
        { title: 'Same time as usual?', body: `${t} is yours. Tell the gym in one tap.` },
        { title: 'Coming in today?', body: `You're often in around ${t}. Say yes or change the time.` },
        { title: 'Gym today?', body: `${t} is your usual. Tap to set your time.` },
      ]
      if (d.streak) list.splice(2, 0, { title: `Your streak is on ${d.streak}`, body: `Today makes it ${d.streak + 1}. Coming in?` })
      return pick(list, seq)
    }
    case 'food':
      return pick([
        { title: 'What was for breakfast?', body: 'Ten seconds to log it while you still remember.' },
        { title: d.diet === 'EGG' || d.diet === 'NON_VEG' ? 'Idli, eggs or nothing?' : 'Idli, poha or nothing?', body: 'Log it before lunch takes over.' },
        { title: 'Breakfast, done?', body: 'Add it now and today\'s total starts right.' },
        { title: 'Log your breakfast', body: 'A quick note now beats guessing tonight.' },
        { title: 'Your morning plate', body: 'What did you have? Add it to your food log.' },
      ], seq)
    case 'protein': {
      const g = d.left ?? 0
      const list: Message[] = [
        { title: `${g} g of protein to go`, body: g <= 35 ? 'One good dinner closes it. See what fits.' : 'Dinner can still cover a good part of it.' },
        { title: 'Protein check', body: `${g} g to go for today. Tap to log dinner.` },
        { title: 'Before dinner', body: `${g} g of protein left. ${foods(d.diet)} help.` },
      ]
      if (g <= 25) list.splice(1, 0, { title: 'Almost there on protein', body: `${g} g left today. ${foods(d.diet)} would do it.` })
      return pick(list, seq)
    }
    case 'board_up':
    case 'board_top': {
      const rank = d.rank ?? 0
      const up = d.up === 1 ? 'one place' : `${d.up} places`
      const board = d.yoga ? 'yoga board' : 'board'
      if (event === 'board_top') return pick([
        { title: 'You\'re in the top 10', body: `${ordinal(rank)} on the ${board} now. Tap to see it.` },
        { title: `Top 10: you're ${ordinal(rank)}`, body: `Up ${up} since last week. See the ${board}.` },
      ], seq)
      return pick([
        { title: `You're ${ordinal(rank)} now`, body: `Up ${up} since last week. See the ${board}.` },
        { title: `Up ${up}`, body: `That puts you ${ordinal(rank)} on the ${board}.` },
      ], seq)
    }
    case 'board_close':
      return pick([
        { title: `One visit from ${ordinal(d.place ?? 0)} place`, body: 'That could be today.' },
        { title: `${ordinal(d.place ?? 0)} place is one visit away`, body: 'Tap to see the board.' },
      ], seq)
  }
  return null
}

/** What the phone shows for a queued row, or null for a row this version does not know. */
export function message(event: string, d: Data, seq: number, now = Date.now()): Message | null {
  const n = Number(d.n ?? 1)
  const name = short(d.name, 'Your client')
  const start = d.starts_at ?? new Date(now).toISOString()
  const minutes = Math.max(1, Math.round((Date.parse(start) - now) / 60000))
  const inTime = minutes >= 55 && minutes <= 65 ? '1 hour' : count(minutes, 'minute')
  switch (event) {
    case 'session_booked':
      return n > 1 ? { title: `${n} sessions booked`, body: 'Tap to see the days.' } : { title: 'Session booked', body: d.starts_at ? `${when(start)}.` : 'Tap to see when.' }
    case 'session_moved': return { title: 'Your session moved', body: d.starts_at ? `Now ${when(start)}.` : 'Tap to see the new time.' }
    case 'session_cancelled': return { title: 'Session cancelled', body: d.starts_at ? `${when(start)} is off. Tap to see what's next.` : 'Tap to see what\'s next.' }
    case 'session_reminder':
      return { title: `Session in ${inTime}`, body: d.name ? `${timeOf(start)} with Coach ${short(d.name, '')}.` : `${timeOf(start)}. See you there.` }
    case 'plan_saved': return { title: 'Your plan is saved', body: 'Tap to see the dates.' }
    case 'plan_ending':
      return { title: 'Your plan ends soon', body: d.end_date ? `Ends ${dayOf(new Date(`${d.end_date}T00:00:00Z`))}. Renew at the front desk.` : 'Renew at the front desk.' }
    case 'bill': return { title: 'New bill', body: 'Tap to see it.' }
    case 'payment': return { title: 'Payment received', body: 'Tap to see your bill.' }
    case 'complaint_answered': return { title: 'Update on your complaint', body: 'Tap to read it.' }
    case 'trainer_message': return { title: 'New message', body: 'Your trainer sent you a message.' }
    case 'client_message': return { title: `${name} sent a message`, body: 'Tap to read it.' }
    case 'client_new':
      return n > 1 ? { title: `${n} new clients`, body: 'Tap to see them.' } : { title: 'New client', body: `${name} is now your client.` }
    case 'client_session_booked': return { title: 'Session booked', body: `${name}, ${when(start)}.` }
    case 'client_session_moved': return { title: 'Session moved', body: `${name}, now ${when(start)}.` }
    case 'client_session_cancelled': return { title: 'Session cancelled', body: `${name}, ${when(start)} is off.` }
    case 'client_session_reminder': return { title: `${name} in ${inTime}`, body: `${timeOf(start)} session. Tap for the plan.` }
    case 'complaint_new':
      return n > 1 ? { title: `${n} new complaints`, body: 'Tap to read them.' } : { title: 'New complaint', body: 'Someone reported a problem. Tap to read it.' }
    case 'signup_new':
      return n > 1 ? { title: `${n} new sign-ups to review`, body: 'Tap to check and approve.' } : { title: 'New sign-up to review', body: 'Tap to check and approve.' }
    case 'equipment_new':
      return n > 1 ? { title: `${n} equipment problems`, body: 'Tap to see them.' } : { title: 'Equipment problem', body: 'A problem was reported. Tap to see it.' }
    // The reader keeps taps while offline and sends them later, so this claims nothing about check-ins.
    case 'device_offline': return { title: 'Fingerprint reader is offline', body: 'No signal for 15 minutes. Check its power and Wi-Fi.' }
    case 'day_done':
      return { title: 'That\'s the day done', body: `${count(d.visits ?? 0, 'visit')}, ${count(d.payments ?? 0, 'payment')}. Tap for the report.` }
  }
  return nudge(event, d, seq)
}
