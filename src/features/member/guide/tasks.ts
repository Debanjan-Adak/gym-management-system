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
  { id: 'busy', label: 'See how busy the gym is', words: ['busy', 'crowd', 'crowded', 'occupancy', 'rush', 'people', 'full', 'peak', 'time to go'], steps: [page('/member/occupancy', 'Tap In the gym.', true)], done: 'This shows how full the gym is, as a number. It never shows who is inside.' },
  { id: 'card', label: 'Show my member card', words: ['card', 'qr', 'scan', 'entry', 'id'], steps: [page('/member/profile', 'Tap Profile.', true)], done: 'Your card is at the top. Show it at the desk.' },
  { id: 'trainer', label: 'Find my trainer', words: ['trainer', 'coach', 'instructor'], gymOnly: true, steps: [page('/member/trainer', 'Tap My trainer.', true)], done: 'Your trainer and their details are here.' },
  { id: 'chat', label: 'Message the gym or my trainer', words: ['chat', 'message', 'text', 'talk', 'ask', 'contact'], gymOnly: true, steps: [page('/member/chat', 'Tap Chat.', true)], done: 'Pick a chat to write a message.' },
  { id: 'progress', label: 'Log my weight and measurements', words: ['progress', 'weight', 'measurement', 'body', 'photo', 'transformation', 'fat'], steps: [page('/member/progress', 'Tap My progress.', true)], done: 'Add a measurement here to see your change over time.' },
  { id: 'nutrition', label: 'Log what I ate', words: ['nutrition', 'food', 'calorie', 'calories', 'meal', 'eat', 'diet', 'kcal'], steps: [page('/member/nutrition', 'Tap Nutrition.', true)], done: 'Add what you ate to see your calories for the day.' },
  { id: 'complaint', label: 'Raise a complaint', words: ['complaint', 'complain', 'issue', 'problem', 'feedback', 'broken', 'report'], steps: [page('/member/complaints', 'Tap Complaints.', true)], done: 'Your complaints and their replies are here. Use the add button to write a new one.' },
  { id: 'profile', label: 'Change my details', words: ['profile', 'details', 'phone', 'number', 'email', 'address', 'birthday', 'photo', 'edit', 'update', 'name'], steps: [page('/member/profile', 'Tap Profile.', true)], done: 'Your details are here. Change them and save.' },
  { id: 'health', label: 'Fill in my health form', words: ['health', 'medical', 'injury', 'allergy', 'emergency contact'], steps: [page('/member/profile', 'Tap Profile.', true)], done: 'Tap Settings, then Health form.' },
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
const link = (prefix: string) => `[data-page] a[href^="${prefix}"]`
const MEMBER_LINK = `${link('/owner/members/')}:not([href$="/deleted"])`
const button = (label: string, text: string): GuideStep => ({ find: `button[aria-label="${label}"]`, text })
/** Billing, then one of its tabs. `there` is what shows the page is already open. */
const billing = (to: string, name: string, there?: string) => [
  opage('/owner/payments', 'Tap Billing.', { skipIf: `a[href="${to}"]` }),
  opage(to, `Tap ${name}.`, { skipIf: there }),
]
const NEW_BILL = 'button[aria-label="New bill"]'
const bills = billing('/owner/bills', 'Bills', NEW_BILL)
const aBill: GuideStep = { find: '[data-page] tbody tr, [data-page] li > button.kit-row', text: 'Tap the bill.' }
const aMember = [opage('/owner/members', 'Tap Members.', { skipIf: MEMBER_LINK }), { find: MEMBER_LINK, text: 'Tap the member. The search box finds anyone.' }]
const memberMenu = button('Member actions', 'Tap the three dots at the top.')
const planMenu: GuideStep = { find: '[aria-label="Memberships"] button[aria-label^="Actions for"]', text: 'Tap the three dots beside the plan.' }
const attendance = opage('/owner/attendance', 'Tap Attendance.', { more: true, skipIf: 'a[href="/owner/devices"]' })
const readers = [attendance, opage('/owner/devices', 'Tap Fingerprint readers.', { skipIf: 'button[aria-label="Add a reader"]' })]

/** The guides under the headings the chat lists them by. */
export const OWNER_GUIDES: { title: string; tasks: GuideTask[] }[] = [
  { title: 'Money', tasks: [
    { id: 'bill', label: 'Make a bill', words: ['bill', 'invoice', 'receipt', 'sell', 'renew', 'charge'], steps: [...bills, button('New bill', 'Tap New bill.')], done: 'Search the member, pick the plan, fill in what they paid now, then save.' },
    { id: 'payment', label: 'Add a payment', words: ['payment', 'paid', 'cash', 'upi', 'collect', 'pay'], steps: [...bills, { ...aBill, text: 'Tap the bill they are paying.' }], done: 'Tap Add payment, pick how they paid and save.' },
    { id: 'send-bill', label: 'Send a bill on WhatsApp', words: ['whatsapp bill', 'send bill', 'send a bill', 'share bill', 'download bill', 'pdf'], steps: [...bills, aBill], done: 'Tap Send on WhatsApp. Download and Print are behind the three dots at the top.' },
    { id: 'void-bill', label: 'Void or reopen a bill', words: ['void a bill', 'void bill', 'void', 'cancel bill', 'delete bill', 'edit bill', 'reopen', 'undo bill', 'wrong bill', 'mistake', 'pay-by date'], steps: [...bills, aBill, { find: 'button[aria-label^="More for bill"]', text: 'Tap the three dots.' }], done: 'Void bill, Reopen bill and Change pay-by date are in this menu. A bill with a payment on it cannot be voided.' },
    { id: 'dues', label: 'See who owes you', words: ['due', 'dues', 'owe', 'unpaid', 'pending', 'balance', 'overdue'], steps: billing('/owner/dues', 'Dues'), done: 'Everyone with money left to pay is listed here.' },
    { id: 'expense', label: 'Add an expense', words: ['expense', 'expenses', 'spent', 'rent', 'electricity', 'spending'], steps: [...billing('/owner/expenses', 'Expenses', 'button[aria-label="Add expense"]'), button('Add expense', 'Tap Add expense.')], done: 'Pick what it was for, type the amount and save.' },
    { id: 'revenue', label: 'Check revenue', words: ['revenue', 'income', 'earning', 'earnings', 'sales', 'report', 'reports', 'profit', 'collection', 'collected', 'turnover', 'money in'], steps: [...billing('/owner/reports', 'Reports', 'button[aria-label^="Report:"]'), { find: 'button[aria-label^="Report:"]', text: 'Tap here to choose a report.' }], done: 'Collection is money taken by day. Revenue is money by plan.' },
    { id: 'download-report', label: 'Download a report', words: ['download report', 'export', 'csv', 'excel', 'spreadsheet', 'download', 'collections report'], steps: [...billing('/owner/reports', 'Reports', 'button[aria-label^="Report:"]'), { find: 'button[aria-label^="Report:"]', text: 'Tap here to choose the report.' }], done: 'Pick a report, then tap its download button. The file opens in Excel.' },
  ] },
  { title: 'Members', tasks: [
    { id: 'add-member', label: 'Add a member', words: ['add member', 'add a member', 'new member', 'register member', 'register a member', 'join', 'enrol', 'enroll', 'admission'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: 'button[aria-label="Add member"], button[data-guide="add-member"]' }), { find: 'button[aria-label="Add member"], button[data-guide="add-member"]', text: 'Tap here to add a member.' }], done: 'Tap Make link and send it on WhatsApp. They fill in the form on their phone, then you approve it in Registrations.' },
    { id: 'members', label: 'Find a member', words: ['find member', 'find a member', 'search member', 'member list', 'look up', 'yoga members', 'filter members'], steps: [opage('/owner/members', 'Tap Members.')], done: 'Type anything in the search: a name, phone, plan or group. The coloured buttons under it filter the list.' },
    { id: 'group-add', label: 'Add several members to a group', words: ['add to group', 'add members to group', 'add members to a group', 'several members', 'select members', 'many members', 'put in group'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: MEMBER_LINK }), { find: '[data-page] button[aria-label="Select members"], [data-page] thead input[type="checkbox"], [data-page] thead [role="checkbox"], [data-page] button[aria-label^="Actions for"]', text: 'Tap here to pick members.' }], done: 'On a phone, tap Add to a group first. Tick the members, then tap Add to group.' },
    { id: 'groups', label: 'Make a member group', words: ['group', 'groups', 'batch', 'category'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: 'a[href="/owner/groups"]' }), opage('/owner/groups', 'Tap Groups.', { skipIf: 'button[aria-label="New group"]' }), button('New group', 'Tap New group.')], done: 'Name the group and save, then add members to it.' },
    { id: 'edit-member', label: 'Edit a member’s details', words: ['edit member', 'edit details', 'change phone', 'change number', 'update member', 'correct name', 'birthday date', 'member details', 'change email', 'change address'], steps: [...aMember, button('Edit details', 'Tap the pencil.')], done: 'Change what you need and save.' },
    { id: 'freeze', label: 'Freeze a membership', words: ['freeze', 'frozen', 'pause', 'hold membership', 'on hold', 'travelling', 'traveling', 'unfreeze', 'resume'], steps: [...aMember, planMenu], done: 'Tap Freeze. To end a freeze early, the same menu says Resume now.' },
    { id: 'cancel-membership', label: 'Cancel a membership', words: ['cancel membership', 'cancel plan', 'stop membership', 'end membership', 'terminate', 'refund'], steps: [...aMember, planMenu], done: 'Tap Cancel membership.' },
    { id: 'member-money', label: 'See what a member has paid', words: ['paid history', 'payment history', 'what has paid', 'member payments', 'receipts of'], steps: aMember, done: 'Tap Money on their page. Their bills and payments are there.' },
    { id: 'member-visits', label: 'See how often a member comes', words: ['how often', 'visits of', 'member visits', 'member attendance', 'stopped coming', 'last visit'], steps: aMember, done: 'Tap Visits on their page. Every visit is there.' },
    { id: 'welcome-card', label: 'Send a welcome card', words: ['welcome card', 'card', 'id card', 'joining card'], steps: [...aMember, memberMenu], done: 'Tap Welcome card.' },
    { id: 'member-password', label: 'Give a member a new password', words: ['member password', 'temporary password', 'forgot password', 'cannot log in', 'reset password'], steps: [...aMember, memberMenu], done: 'Tap Temporary password, then give it to them. They choose their own after they log in.' },
    { id: 'block-member', label: 'Block or delete a member', words: ['block', 'unblock', 'ban', 'delete member', 'remove member', 'suspend'], steps: [...aMember, memberMenu], done: 'Block and Delete are in this menu. A deleted member can be restored later.' },
    { id: 'deleted', label: 'Restore a deleted member', words: ['deleted', 'removed member', 'restore', 'recover'], steps: [opage('/owner/members', 'Tap Members.', { skipIf: 'a[href="/owner/members/deleted"]' }), opage('/owner/members/deleted', 'Tap Deleted.')], done: 'Tap the three dots beside the member to restore them.' },
  ] },
  { title: 'Registrations and attendance', tasks: [
    { id: 'review-signups', label: 'Approve new registrations', words: ['approve', 'review', 'registration', 'registrations', 'pending sign', 'new sign'], steps: [opage('/owner/registrations', 'Tap Registrations.', { more: true })], done: 'Open a request to approve or reject it. Approved people join the fingerprint waiting list.' },
    { id: 'invite', label: 'Send a sign-up link', words: ['invite', 'invitation', 'qr', 'link', 'sign-up link', 'signup link'], steps: [opage('/owner/registrations', 'Tap Registrations.', { more: true, skipIf: 'nav[aria-label="Add someone"]' }), { find: 'nav[aria-label="Add someone"] button', text: 'Tap New member, or New trainer beside it.' }], done: 'Tap Make link, then send it on WhatsApp or show the code.' },
    { id: 'fingerprint', label: 'Register a fingerprint', words: ['register fingerprint', 'register a fingerprint', 'add fingerprint', 'finger', 'biometric', 'waiting list', 'enrol finger', 'enroll finger'], steps: [opage('/owner/registrations', 'Tap Registrations.', { more: true, skipIf: '[data-page] [role="tab"]' }), { find: '[data-page] [role="tab"]:nth-of-type(2)', text: 'Tap Fingers.' }], done: 'Tap Add to put someone on the list. Drag names to change who goes next. Press REGISTER on the reader to take the next person.' },
    { id: 'add-reader', label: 'Add a fingerprint reader', words: ['add reader', 'add a reader', 'new reader', 'device', 'devices', 'machine offline', 'reader offline'], steps: [...readers, button('Add a reader', 'Tap Add a reader.')], done: 'Name the reader and save. The list shows whether each one is online.' },
    { id: 'attendance', label: 'See who came today', words: ['attendance', 'visit', 'came', 'check in', 'checkin', 'fingerprint'], steps: [opage('/owner/attendance', 'Tap Attendance.', { more: true })], done: 'Every visit is listed here. The period at the top shows other days.' },
    { id: 'staff-attendance', label: 'See if staff came on time', words: ['staff attendance', 'trainer attendance', 'receptionist attendance', 'staff late', 'late staff', 'staff on time', 'team attendance'], steps: [attendance], done: 'Tap Team. Each person shows their role, when they came and whether they were late.' },
    { id: 'busy-hours', label: 'See the busiest hours', words: ['busy hours', 'peak hours', 'rush hour', 'crowd', 'crowded', 'when busy', 'busiest'], steps: [opage('/owner/dashboard', 'Tap Overview.')], done: 'Arrivals by hour is on Overview. A taller bar means more people came.' },
  ] },
  { title: 'Messages', tasks: [
    { id: 'messages', label: 'Send a WhatsApp message', words: ['message', 'messages', 'broadcast', 'text members', 'whatsapp', 'wish', 'diwali'], steps: [opage('/owner/messages', 'Tap Messages.', { more: true })], done: 'Pick a message, then a group or a person. The preview shows what they get.' },
    { id: 'remind-ending', label: 'Remind people whose plan is ending', words: ['remind', 'reminder', 'plan ending', 'ending soon', 'expiring', 'renewal reminder', 'expired members'], steps: [opage('/owner/messages', 'Tap Messages.', { more: true })], done: 'Tap Plan ending, then send to each person in turn. The message is already written.' },
    { id: 'birthday', label: 'Wish someone a happy birthday', words: ['birthday', 'birthdays', 'birthday wish'], steps: [opage('/owner/dashboard', 'Tap Overview.')], done: 'Birthdays today shows who it is. Tap it to send a wish on WhatsApp.' },
    { id: 'community', label: 'Post news to members', words: ['community', 'post', 'news', 'announcement', 'announce', 'notice'], steps: [opage('/owner/community', 'Tap Community.', { more: true, skipIf: 'button[aria-label="New post"]' }), button('New post', 'Tap New post.')], done: 'Write it and post. Members see it in their app.' },
    { id: 'reply-complaint', label: 'Reply to a complaint', words: ['complaint', 'complain', 'reply complaint', 'resolve complaint', 'close complaint', 'answer complaint', 'respond', 'feedback'], steps: [opage('/owner/complaints', 'Tap Complaints.', { more: true, skipIf: link('/owner/complaints/') }), { find: link('/owner/complaints/'), text: 'Tap a complaint.' }], done: 'Pick a status, write what you did, then tap Save and notify member. Nothing is sent before that.' },
    { id: 'chat-logs', label: 'Read chat records', words: ['chat log', 'chat logs', 'chat records', 'conversation records', 'member chats'], steps: [opage('/owner/messages', 'Tap Messages.', { more: true, skipIf: 'a[href="/owner/chat-logs"]' }), opage('/owner/chat-logs', 'Tap Chat records.')], done: 'Chats between members and trainers are here.' },
  ] },
  { title: 'Team', tasks: [
    { id: 'add-trainer', label: 'Add a trainer', words: ['add trainer', 'add a trainer', 'register trainer', 'register a trainer', 'new trainer', 'hire trainer'], steps: [opage('/owner/team', 'Tap Team.', { more: true, skipIf: 'button[aria-label="Add a trainer"]' }), button('Add a trainer', 'Tap Add a trainer.')], done: 'Tap Make link and send it. They fill in their own details.' },
    { id: 'pay-staff', label: 'Pay staff', words: ['pay staff', 'salary', 'pay slip', 'payslip', 'wages', 'pay trainer', 'pay receptionist'], steps: [opage('/owner/team', 'Tap Team.', { more: true, skipIf: link('/owner/team/') }), { find: link('/owner/team/'), text: 'Tap the person.' }], done: 'Their pay, cuts, advances and pay slip are on this page.' },
    { id: 'receptionists', label: 'See your receptionists', words: ['receptionist', 'receptionists', 'front desk staff'], steps: [opage('/owner/team', 'Tap Team.', { more: true, skipIf: 'a[href="/owner/receptionists"]' }), opage('/owner/receptionists', 'Tap Receptionists.')], done: 'Tap a person for their pay and attendance.' },
    { id: 'team', label: 'See staff and shifts', words: ['staff', 'team', 'trainer', 'employee', 'shift', 'shifts'], steps: [opage('/owner/team', 'Tap Team.', { more: true })], done: 'Staff, Today, Shifts and Attendance are at the top.' },
  ] },
  { title: 'Plans and gym', tasks: [
    { id: 'new-plan', label: 'Add a membership plan', words: ['new plan', 'add plan', 'add a plan', 'create plan', 'membership plan', 'monthly plan', 'yearly plan'], steps: [opage('/owner/plans', 'Tap Plans.', { more: true, skipIf: 'button[aria-label="New plan"]' }), button('New plan', 'Tap New plan.')], done: 'Name it, set the days and the price, then save.' },
    { id: 'plans', label: 'Change a plan or its price', words: ['plan', 'price', 'pricing', 'fee', 'package'], steps: [opage('/owner/plans', 'Tap Plans.', { more: true, skipIf: link('/owner/plans/') }), { find: link('/owner/plans/'), text: 'Tap the plan.' }], done: 'Change the price or days and save.' },
    { id: 'pt-plan', label: 'Add a PT plan or service', words: ['pt plan', 'personal training', 'service', 'yoga class', 'add service'], steps: [opage('/owner/plans', 'Tap Plans.', { more: true, skipIf: 'a[href="/owner/services"]' }), opage('/owner/services', 'Tap PT and services.', { skipIf: 'button[aria-label="New PT plan or service"]' }), button('New PT plan or service', 'Tap the add button.')], done: 'Fill in the service and its price, then save.' },
    { id: 'fault', label: 'Report a broken machine', words: ['broken machine', 'repair', 'fault', 'maintenance', 'machine problem', 'not working', 'report a machine'], steps: [opage('/owner/equipment', 'Tap Equipment.', { more: true, skipIf: 'button[aria-label="Add equipment"]' }), { find: '[data-page] button[aria-label^="Actions for"]', text: 'Tap the three dots beside the machine.' }], done: 'Tap Report a problem. When it is repaired, tap Fixed in the To fix list.' },
    { id: 'equipment', label: 'Add equipment', words: ['equipment', 'machine', 'treadmill', 'add machine'], steps: [opage('/owner/equipment', 'Tap Equipment.', { more: true, skipIf: 'button[aria-label="Add equipment"]' }), button('Add equipment', 'Tap Add equipment.')], done: 'Fill in the machine and save.' },
    { id: 'closures', label: 'Mark a holiday', words: ['holiday', 'holidays', 'closed', 'closure', 'off day'], steps: [opage('/owner/closures', 'Tap Holidays.', { more: true, skipIf: 'button[aria-label="Add holiday"]' }), button('Add holiday', 'Tap Add holiday.')], done: 'Pick the days and close the gym.' },
    { id: 'public-profile', label: 'Edit what visitors see', words: ['public profile', 'website', 'about the gym', 'visitors', 'logo', 'gym name', 'gym address'], steps: [opage('/owner/public-profile', 'Tap Public profile.', { more: true })], done: 'The card shows the page as visitors see it. Change a field, then tap Save changes.' },
    { id: 'settings', label: 'Change gym settings', words: ['setting', 'settings', 'hours', 'gstin', 'tax', 'capacity'], steps: [opage('/owner/settings', 'Tap Gym settings.', { more: true })], done: 'Tap a section, change it, then save.' },
    { id: 'password', label: 'Change my password', words: ['password', 'my password', 'account', 'login', 'log in', 'sign in'], steps: [opage('/owner/account', 'Tap Account, then Change password.', { more: true })], done: 'Type the new password and save.' },
    { id: 'notifications', label: 'Read my notifications', words: ['notification', 'notifications', 'bell', 'alerts'], steps: [opage('/owner/notifications', 'Tap the bell.')], done: 'Alerts for the gym are here.' },
  ] },
]
export const OWNER_TASKS: GuideTask[] = OWNER_GUIDES.flatMap((g) => g.tasks)

/** "How do I…", "show me…", "I want to…", or a plain command ("add a member"): a request to be shown, not a question about the
 *  figures. "How many members came" is a question about the figures, so a bare "how" is not enough. */
const HOW = /\b(how (do|can|to|should|would|will)|how i\b|where (do|can|is|are|to)|show me|guide me|take me|help me|teach me|walk me|i want to|i need to|i would like to|i'd like to|can i|can you|steps? to|way to|what do i do|kaise|kahan|kaha)\b/i
export const asksHow = (input: string) =>
  HOW.test(input) ||
  /^\s*(please\s+)?(add|create|make|new|record|send|change|edit|find|mark|open|go to|cancel|void|post|invite|approve|register|download|reopen|freeze|pay|print|check|see|view|update|delete|block)\b/i.test(input)
/** The part of asksHow that is certainly a how-to question (used to offer the list when no guide matches). */
export const isHowQuestion = (input: string) => HOW.test(input)
