/** Things a member can ask the guide to show them. Each step names the control to tap (a CSS selector), found among the
 *  controls that are on screen right now. When that control is not on screen yet (it sits behind More), `via` names the
 *  control to tap first. The guide never taps anything itself: it only highlights, and the member does the tapping. */
export type GuideStep = { find: string; text: string; via?: { find: string[]; text: string } }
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
