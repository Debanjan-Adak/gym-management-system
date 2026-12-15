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
    // A word counts from the start of a word ('end' is not in 'attendance'); longer matches count more.
    const score = t.words.reduce((n, w) => n + (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(q) ? w.length : 0), 0)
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
  { id: 'add-member', label: 'Add a member', words: ['add member', 'add a member', 'new member', 'join', 'enrol', 'enroll', 'admission'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: 'a[aria-label="Add a member or trainer"]' }), button('Add a member or trainer', 'Tap the add button.')], done: 'Fill in the details and send the invite.' },
  { id: 'members', label: 'Find a member', words: ['find member', 'find a member', 'search member', 'member list', 'look up'], steps: [opage('/owner/members', 'Tap Members.')], done: 'Search by name, email, phone or plan end.' },
  { id: 'void-bill', label: 'Cancel, edit or reopen a bill', words: ['void a bill', 'void bill', 'void', 'cancel bill', 'delete bill', 'edit bill', 'reopen', 'undo bill', 'wrong bill', 'mistake'], steps: [opage('/owner/payments', 'Tap Money.', { skipIf: 'button[aria-label="New bill"], a[href="/owner/dues"]' }), opage('/owner/bills', 'Tap Bills.', { skipIf: 'button[aria-label="New bill"]' }), { find: 'tbody tr', text: 'Tap the bill.' }], done: 'At the top right of the bill: the pencil edits the date and note, the circle with a line voids it, the arrow reopens a voided bill. A bill with a payment on it cannot be voided.' },
  { id: 'new-plan', label: 'Add a membership plan', words: ['new plan', 'add plan', 'create plan', 'membership plan', 'monthly plan', 'yearly plan'], steps: [opage('/owner/plans', 'Tap Plans.', { more: true, skipIf: 'a[aria-label="New plan"]' }), { find: 'a[aria-label="New plan"], button[aria-label="New plan"]', text: 'Tap the add button.' }], done: 'Name it, set the days and the price, then save.' },
  { id: 'pt-plan', label: 'Add a PT plan or service', words: ['pt plan', 'personal training', 'service', 'yoga class', 'add service'], steps: [opage('/owner/plans', 'Tap Plans.', { more: true, skipIf: 'a[href="/owner/services"]' }), opage('/owner/services', 'Tap PT and services.', { skipIf: 'a[aria-label="New PT plan or service"]' }), { find: 'a[aria-label="New PT plan or service"], button[aria-label="New PT plan or service"]', text: 'Tap the add button.' }], done: 'Fill in the service and its price, then save.' },
  { id: 'invite', label: 'Invite someone to sign up', words: ['invite', 'invitation', 'qr', 'link', 'sign-up link', 'signup link'], steps: [opage('/owner/invitations', 'Tap Sign-ups.', { skipIf: 'button[aria-label="New invitation"]' }), { find: 'button[aria-label="New invitation"]', text: 'Tap the add button.' }], done: 'Pick who it is for and share the link or QR.' },
  { id: 'review-signups', label: 'Approve new sign-ups', words: ['approve', 'review', 'registration', 'registrations', 'pending sign', 'new sign'], steps: [opage('/owner/invitations', 'Tap Sign-ups.', { skipIf: 'a[href="/owner/registrations"]' }), opage('/owner/registrations', 'Tap To review.')], done: 'Open a request to approve or reject it. Approved people join the fingerprint waiting list.' },
  { id: 'fingerprint', label: 'Register a fingerprint', words: ['fingerprint', 'finger', 'reader', 'biometric', 'waiting list', 'enrol finger', 'enroll finger'], steps: [opage('/owner/attendance', 'Tap Attendance.', { more: true, skipIf: 'a[href="/owner/devices"]' }), opage('/owner/devices', 'Tap Fingerprint readers.')], done: 'The waiting list is here. Drag a name, or use its menu, to move it up or down. Press REGISTER on the reader to take the next person.' },
  { id: 'groups', label: 'Make a member group', words: ['group', 'groups', 'batch', 'category'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: 'a[href="/owner/groups"]' }), opage('/owner/groups', 'Tap Groups.', { skipIf: 'button[aria-label="New group"]' }), { find: 'button[aria-label="New group"]', text: 'Tap the add button.' }], done: 'Name the group, then add members to it.' },
  { id: 'deleted', label: 'Find a deleted member', words: ['deleted', 'removed member', 'restore', 'recover'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: 'a[href="/owner/members/deleted"]' }), opage('/owner/members/deleted', 'Tap Deleted.')], done: 'Deleted members are listed here.' },
  { id: 'equipment', label: 'Add equipment or report a fault', words: ['equipment', 'machine', 'repair', 'broken machine', 'treadmill', 'fault', 'maintenance'], steps: [opage('/owner/equipment', 'Tap Equipment.', { more: true, skipIf: 'a[aria-label="Add equipment"]' }), { find: 'a[aria-label="Add equipment"], button[aria-label="Add equipment"]', text: 'Tap the add button to add a machine. To report a fault, open the machine instead.' }], done: 'Fill in the machine and save.' },
  { id: 'messages', label: 'Send a WhatsApp message to members', words: ['message', 'messages', 'broadcast', 'remind', 'reminder', 'text members', 'announce on whatsapp'], steps: [opage('/owner/messages', 'Tap Messages.', { more: true })], done: 'Pick a ready-made message and send it on WhatsApp.' },
  { id: 'community', label: 'Post news to members', words: ['community', 'post', 'news', 'announcement', 'announce', 'notice'], steps: [opage('/owner/community', 'Tap Community.', { more: true })], done: 'Write a post. Members see it in their app.' },
  { id: 'public-profile', label: 'Edit what visitors see about the gym', words: ['public profile', 'website', 'about the gym', 'photos of gym', 'visitors', 'logo', 'gym name'], steps: [opage('/owner/public-profile', 'Tap Public profile.', { more: true })], done: 'The gym name, logo and details visitors see are here.' },
  { id: 'password', label: 'Change my password', words: ['password', 'account', 'login', 'log in', 'sign in'], steps: [opage('/owner/account', 'Tap Account and password.', { more: true })], done: 'Type the new password and save.' },
  { id: 'attendance', label: 'See who came today', words: ['attendance', 'visit', 'came', 'check in', 'checkin', 'fingerprint'], steps: [opage('/owner/attendance', 'Tap Attendance.', { more: true })], done: 'Visits are listed by day.' },
  { id: 'plans', label: 'Change plans and prices', words: ['plan', 'price', 'pricing', 'fee', 'package'], steps: [opage('/owner/plans', 'Tap Plans.', { more: true })], done: 'Open a plan to change it, or add a new one.' },
  { id: 'team', label: 'Manage staff and pay', words: ['staff', 'team', 'salary', 'trainer', 'receptionist', 'employee'], steps: [opage('/owner/team', 'Tap Team and pay.', { more: true })], done: 'Staff and their pay are here.' },
  { id: 'complaints', label: 'Read complaints', words: ['complaint', 'complain', 'issue', 'feedback'], steps: [opage('/owner/complaints', 'Tap Complaints.')], done: 'Open a complaint to reply.' },
  { id: 'settings', label: 'Change gym settings', words: ['setting', 'settings', 'gym name', 'hours', 'logo', 'address', 'gstin', 'tax'], steps: [opage('/owner/settings', 'Tap Gym settings.', { more: true })], done: 'Gym details, like the most people the gym holds, are here.' },
  { id: 'closures', label: 'Mark a holiday', words: ['holiday', 'closed', 'closure', 'off day'], steps: [opage('/owner/closures', 'Tap Holidays and closed days.', { more: true })], done: 'Add the day the gym is closed.' },
]

/** "How do I…", "show me…", or a plain command ("add a member"): a request to be shown, not a question about the figures.
 *  "How many members came" is a question about the figures, so a bare "how" is not enough. */
export const asksHow = (input: string) =>
  /\b(how (do|can|to|should|would)|where (do|can|is|are)|show me|guide me|take me|help me|teach me|walk me)\b/i.test(input) ||
  /^\s*(please\s+)?(add|create|make|new|record|send|change|edit|find|mark|open|go to|cancel|void|post|invite|approve|register|download|reopen)\b/i.test(input)
/** The part of asksHow that is certainly a how-to question (used to say "I can't guide that yet"). */
export const isHowQuestion = (input: string) => /\b(how (do|can|to|should|would)|where (do|can)|show me how|guide me|walk me)\b/i.test(input)
