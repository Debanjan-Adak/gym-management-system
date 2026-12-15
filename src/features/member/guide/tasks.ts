/** Things a member can ask the guide to show them. Each step names the control to tap (a CSS selector), found among the
 *  controls that are on screen right now. When that control is not on screen yet (it sits behind More), `via` names the
 *  control to tap first. The guide never taps anything itself: it only highlights, and the member does the tapping. */
export type GuideStep = { find: string; text: string; via?: { find: string[]; text: string }; skipIf?: string }
export type GuideTask = { id: string; label: string; words: string[]; gymOnly?: boolean; steps: GuideStep[]; done: string }

const MORE = { find: ['a[href="/member/more"]', 'button[aria-label="More"]'], text: 'Tap More. What you are looking for is inside.' }
const page = (to: string, text: string, behindMore = false): GuideStep => ({ find: `a[href="${to}"]`, text, via: behindMore ? MORE : undefined })

export const GUIDE_TASKS: GuideTask[] = [
  { id: 'plan', label: 'See my plan and when it ends', words: ['plan', 'expire', 'expiry', 'end', 'renew', 'membership', 'valid', 'payment', 'paid', 'bill', 'due'], steps: [page('/member/membership', 'Tap Plan.')], done: 'Your plan, its dates and your payments are on this page.' },
  { id: 'attendance', label: 'See my attendance', words: ['attendance', 'visit', 'came', 'check in', 'checkin', 'streak', 'calendar', 'history'], steps: [page('/member/attendance', 'Tap Attendance.')], done: 'Every day you came is marked on the calendar.' },
  { id: 'workouts', label: 'Open my workouts', words: ['workout', 'exercise', 'routine', 'training plan', 'gym plan'], gymOnly: true, steps: [page('/member/workouts', 'Tap Workouts.')], done: 'Your workouts are listed here.' },
  { id: 'busy', label: 'See how busy the gym is', words: ['busy', 'crowd', 'crowded', 'occupancy', 'rush', 'people', 'full', 'peak', 'time to go'], steps: [page('/member/occupancy', 'Tap Busy (or How busy).', true)], done: 'This shows how full the gym is, as a number. It never shows who is inside.' },
  { id: 'card', label: 'Show my member card', words: ['card', 'qr', 'scan', 'entry', 'id'], steps: [page('/member/card', 'Tap Member card.', true)], done: 'Show this card at the desk.' },
  { id: 'trainer', label: 'Find my trainer', words: ['trainer', 'coach', 'instructor'], gymOnly: true, steps: [page('/member/trainer', 'Tap My trainer.', true)], done: 'Your trainer and their details are here.' },
  { id: 'chat', label: 'Message the gym or my trainer', words: ['chat', 'message', 'text', 'talk', 'ask', 'contact'], gymOnly: true, steps: [page('/member/chat', 'Tap Chat.', true)], done: 'Pick a chat to write a message.' },
  { id: 'progress', label: 'Log my weight and measurements', words: ['progress', 'weight', 'measurement', 'body', 'photo', 'transformation', 'fat'], steps: [page('/member/progress', 'Tap My progress.', true)], done: 'Add a measurement here to see your change over time.' },
  { id: 'nutrition', label: 'Log what I ate', words: ['nutrition', 'food', 'calorie', 'calories', 'meal', 'eat', 'diet', 'kcal'], steps: [page('/member/nutrition', 'Tap Nutrition.', true)], done: 'Add what you ate to see your calories for the day.' },
  { id: 'complaint', label: 'Raise a complaint', words: ['complaint', 'complain', 'issue', 'problem', 'feedback', 'broken', 'report'], steps: [page('/member/complaints', 'Tap Complaints.', true)], done: 'Your complaints and their replies are here. Use the add button to write a new one.' },
  { id: 'profile', label: 'Change my details', words: ['profile', 'details', 'phone', 'number', 'email', 'address', 'birthday', 'photo', 'edit', 'update', 'name'], steps: [page('/member/profile', 'Tap Profile.', true)], done: 'Your details are here. Change them and save.' },
  { id: 'notifications', label: 'Read my notifications', words: ['notification', 'notifications', 'alert', 'bell', 'reminder', 'announcement'], steps: [page('/member/notifications', 'Tap the bell.')], done: 'Messages from the gym are here.' },
]

/** The task whose words best match what the member typed, or null. */
export function matchTask(input: string, tasks: GuideTask[]) {
  const q = input.toLowerCase()
  let best: GuideTask | null = null
  let top = 0
  for (const t of tasks) {
    const score = t.words.reduce((n, w) => n + (q.includes(w) ? 1 : 0), 0)
    if (score > top) { top = score; best = t }
  }
  return best
}

// ---- The owner's tasks. Steps can be tabs, menu entries or buttons inside a page. `skipIf` skips a step when the member
// of the next step is already on screen (for example, already on the Bills page).
const OMORE = { find: ['a[href="/owner/more"]', 'button[aria-label="More"]'], text: 'Tap More. What you are looking for is inside.' }
const opage = (to: string, text: string, o: { more?: boolean; skipIf?: string } = {}): GuideStep => ({ find: `a[href="${to}"]`, text, via: o.more ? OMORE : undefined, skipIf: o.skipIf })
const button = (label: string, text: string): GuideStep => ({ find: `button[aria-label="${label}"], a[aria-label="${label}"]`, text })

export const OWNER_TASKS: GuideTask[] = [
  { id: 'bill', label: 'Make a bill', words: ['bill', 'invoice', 'receipt', 'sell', 'renew', 'charge'], steps: [opage('/owner/payments', 'Tap Money.', { skipIf: 'a[href="/owner/bills"][aria-current="page"], button[aria-label="New bill"]' }), opage('/owner/bills', 'Tap Bills.', { skipIf: 'button[aria-label="New bill"]' }), button('New bill', 'Tap New bill. Then search the member and pick the plan.')], done: 'Search the member, pick the plan, then Save and send.' },
  { id: 'send-bill', label: 'Send a bill on WhatsApp', words: ['whatsapp', 'send bill', 'share bill', 'download bill', 'pdf'], steps: [opage('/owner/payments', 'Tap Money.', { skipIf: 'button[aria-label="New bill"]' }), opage('/owner/bills', 'Tap Bills.', { skipIf: 'button[aria-label="New bill"]' }), { find: 'button[aria-label^="Send on WhatsApp"], button[title="Send on WhatsApp"]', text: 'Tap the green WhatsApp icon on the bill.' }], done: 'The PDF is ready to send. Download and Send are the two icons beside it.' },
  { id: 'payment', label: 'Record a payment', words: ['payment', 'paid', 'cash', 'upi', 'collect', 'pay'], steps: [opage('/owner/payments', 'Tap Money.', { skipIf: 'a[href="/owner/bills"]' }), opage('/owner/bills', 'Tap Bills.'), { find: 'tbody tr', text: 'Tap the bill. Then tap the rupee icon at the top right.' }], done: 'In the bill window, tap the rupee icon, pick how it was paid and save.' },
  { id: 'revenue', label: 'Check revenue', words: ['revenue', 'income', 'earning', 'earnings', 'sales', 'report', 'reports', 'profit', 'collection', 'collected', 'turnover', 'money in'], steps: [opage('/owner/payments', 'Tap Money.', { skipIf: 'a[href="/owner/reports"]' }), opage('/owner/reports', 'Tap Reports.')], done: 'Revenue and collections are here, by month.' },
  { id: 'dues', label: 'See who owes money', words: ['due', 'dues', 'owe', 'unpaid', 'pending', 'balance', 'overdue'], steps: [opage('/owner/payments', 'Tap Money.', { skipIf: 'a[href="/owner/dues"]' }), opage('/owner/dues', 'Tap Dues.')], done: 'Everyone with money left to pay is listed here.' },
  { id: 'add-member', label: 'Add a member', words: ['add member', 'new member', 'register', 'sign up', 'signup', 'invite', 'join', 'enrol', 'enroll', 'admission'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: 'a[aria-label="Add a member or trainer"]' }), button('Add a member or trainer', 'Tap the add button.')], done: 'Fill in the details and send the invite.' },
  { id: 'members', label: 'Find a member', words: ['find member', 'search member', 'member list', 'members', 'look up'], steps: [opage('/owner/members', 'Tap Members.')], done: 'Search by name, email, phone or plan end.' },
  { id: 'attendance', label: 'See who came today', words: ['attendance', 'visit', 'came', 'check in', 'checkin', 'fingerprint'], steps: [opage('/owner/attendance', 'Tap Attendance.', { more: true })], done: 'Visits are listed by day.' },
  { id: 'plans', label: 'Change plans and prices', words: ['plan', 'price', 'pricing', 'fee', 'package'], steps: [opage('/owner/plans', 'Tap Plans.', { more: true })], done: 'Open a plan to change it, or add a new one.' },
  { id: 'team', label: 'Manage staff and pay', words: ['staff', 'team', 'salary', 'trainer', 'receptionist', 'employee'], steps: [opage('/owner/team', 'Tap Team and pay.', { more: true })], done: 'Staff and their pay are here.' },
  { id: 'complaints', label: 'Read complaints', words: ['complaint', 'complain', 'issue', 'feedback'], steps: [opage('/owner/complaints', 'Tap Complaints.')], done: 'Open a complaint to reply.' },
  { id: 'settings', label: 'Change gym settings', words: ['setting', 'settings', 'gym name', 'hours', 'logo', 'address', 'gstin', 'tax'], steps: [opage('/owner/settings', 'Tap Gym settings.', { more: true })], done: 'Gym details are here. Business name, address and tax on bills are in the bill settings of your gym.' },
  { id: 'closures', label: 'Mark a holiday', words: ['holiday', 'closed', 'closure', 'off day'], steps: [opage('/owner/closures', 'Tap Holidays and closed days.', { more: true })], done: 'Add the day the gym is closed.' },
]

/** True when the words read like a request to be shown how, not a question about the gym's figures. */
export const asksHow = (input: string) => /\b(how|where|show|guide|take me|open|go to|add|create|make|new|record|send|change|edit|find|mark|manage)\b/i.test(input)
