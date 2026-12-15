import InvitationsPage from '@/features/owner/InvitationsPage'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import '../index.css'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { DeskPage, ReceptionMembersPage, ReceptionPaymentsPage, ReceptionMorePage } from '@/features/reception/ReceptionPages'
import { TrainerHome, TrainerClients, TrainerWorkouts, TrainerSchedule, NewWorkout } from '@/features/trainer/TrainerPages'
import ClientDetailPage from '@/features/trainer/ClientDetailPage'
import MessagesPage from '@/features/staff/comms/MessagesPage'
import TemplatesPage from '@/features/staff/comms/TemplatesPage'
import { todayIst, addDays } from '@/features/owner/ist'

// Scratch harness (not shipped): staff pages with a hand-filled query cache so layout can be looked at signed out.
const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
const iso = (daysAgo: number, h: number, m = 0) => {
  const d = new Date(Date.now() - daysAgo * 86_400_000)
  d.setUTCHours(h - 6, m - 30 + 60, 0, 0)
  return d.toISOString()
}
const today = todayIst()
const names = ['Aarav Mehta', 'Diya Shah', 'Kabir Rao', 'Meera Iyer', 'Rohan Das', 'Priyanka Venkataraghavan Subramanian', 'Sam']
const rows = names.map((n, i) => ({
  user_id: `m${i}`, full_name: n, email: `${n.split(' ')[0].toLowerCase()}@example.com`, phone: '+9198765432' + String(10 + i), date_of_birth: null, avatar_path: null,
  member_class: i === 3 ? 'EXPIRED' : i === 4 ? 'INACTIVE' : 'ACTIVE', sub_status: i === 3 ? 'EXPIRED' : i === 4 ? null : i === 5 ? 'FROZEN' : 'ACTIVE',
  sub_plan: i === 4 ? null : 'Monthly', sub_end: i === 4 ? null : addDays(today, i === 3 ? -4 : i * 3 + 1), group_ids: [], deleted_at: null, inside: i === 1,
}))
qc.setQueryData(['staff', 'member-search', ''], rows)
qc.setQueryData(['staff', 'directory', false], rows)
qc.setQueryData(['staff', 'groups'], [])
qc.setQueryData(['public', 'profile'], { gym_name: 'Gym' })
qc.setQueryData(['staff', 'templates'], [
  { id: 't1', name: 'Plan ending soon', kind: 'EXPIRY_REMINDER', body: 'Hi {name}, your {plan} plan ends on {end_date}.\nRenew at the desk to keep training. – {gym}', updated_at: iso(2, 9) },
  { id: 't2', name: 'Holiday closure', kind: 'GENERAL', body: 'The gym is closed tomorrow for the holiday. See you the day after!', updated_at: iso(9, 9) },
])
qc.setQueryData(['staff', 'desk'], {
  occupancy: 12, pendingRegs: 2,
  ending: [0, 2, 5].map((n, i) => ({ id: `s${i}`, member_user_id: `m${i}`, plan_name_snapshot: 'Monthly', end_date: addDays(today, n), name: names[i] })),
  inside: [1, 0, 5].map((i, k) => ({ id: `a${k}`, member_user_id: `m${i}`, check_in: new Date(Date.now() - (50 + k * 40) * 60_000).toISOString(), name: names[i] })),
})
qc.setQueryData(['staff', 'financial-summary', today, today], [
  { payment_method: 'UPI', payments: 6, collected: 9000, refunded: 0, net: 9000 },
  { payment_method: 'CASH', payments: 2, collected: 4000, refunded: 1000, net: 3000 },
])
qc.setQueryData(['staff', 'recent-payments'], names.slice(0, 5).map((n, i) => ({ id: `p${i}`, member_user_id: `m${i}`, amount: 1500 + i * 500, payment_method: i % 2 ? 'CASH' : 'UPI', status: i === 3 ? 'PENDING' : i === 4 ? 'FAILED' : 'SUCCESS', paid_at: iso(i, 11), created_at: iso(i, 11), name: n })))

const clients = names.slice(0, 5).map((n, i) => ({ link_id: `l${i}`, member_user_id: `m${i}`, full_name: n, email: `x${i}@example.com`, phone: '+9198765432' + String(10 + i), sub_status: i === 3 ? 'EXPIRED' : i === 4 ? null : 'ACTIVE', last_visit: i === 4 ? null : iso(i, 18), started_on: '2026-10-0' + (i + 1) }))
qc.setQueryData(['trainer', 'clients'], clients)
const at = (h: number, dayOffset = 0) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(h, 0, 0, 0); return d.toISOString() }
qc.setQueryData(['trainer', 'appointments'], [
  { id: 'q1', member_user_id: 'm0', starts_at: at(7), ends_at: at(8), status: 'SCHEDULED', trainer_notes: null },
  { id: 'q2', member_user_id: 'm1', starts_at: at(18), ends_at: at(19), status: 'SCHEDULED', trainer_notes: null },
  { id: 'q3', member_user_id: 'm2', starts_at: at(9, 1), ends_at: at(10, 1), status: 'SCHEDULED', trainer_notes: null },
  { id: 'q4', member_user_id: 'm3', starts_at: at(6, -1), ends_at: at(7, -1), status: 'COMPLETED', trainer_notes: null },
  { id: 'q5', member_user_id: 'm4', starts_at: at(17, -1), ends_at: at(18, -1), status: 'NO_SHOW', trainer_notes: null },
])
qc.setQueryData(['trainer', 'closures', today, addDays(today, 14)], new Map())
const ex = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, exercise_order: i + 1, exercise_name: ['Bench press', 'Squat', 'Row'][i % 3], sets: 4, reps: '8', weight_kg: 40 + i * 5 }))
qc.setQueryData(['trainer', 'workouts'], [
  { id: 'w1', title: 'Push day', session_date: iso(0, 10), status: 'DRAFT', trainer_notes: null, member_user_id: 'm0', workout_exercises: ex(3), workout_confirmations: [] },
  { id: 'w2', title: 'Leg day with a very long title to check truncation', session_date: iso(2, 10), status: 'SUBMITTED', trainer_notes: null, member_user_id: 'm1', workout_exercises: ex(2), workout_confirmations: [{ response: 'CONFIRMED', member_comment: 'Felt great' }] },
  { id: 'w3', title: 'Pull day', session_date: iso(4, 10), status: 'SUBMITTED', trainer_notes: null, member_user_id: 'm2', workout_exercises: ex(3), workout_confirmations: [{ response: 'DISPUTED', member_comment: 'Too heavy' }] },
  { id: 'w4', title: 'Cardio', session_date: iso(6, 10), status: 'SUBMITTED', trainer_notes: null, member_user_id: 'm3', workout_exercises: ex(1), workout_confirmations: [] },
])
qc.setQueryData(['progress', 'm0'], [
  { id: 'b1', measured_on: '2026-10-01', weight_kg: 82, waist_cm: 90, bicep_cm: null, leg_cm: null, mid_abs_cm: null, chest_cm: null },
  { id: 'b2', measured_on: '2026-11-01', weight_kg: 79.5, waist_cm: 87, bicep_cm: null, leg_cm: null, mid_abs_cm: null, chest_cm: null },
])

const page = new URLSearchParams(location.search).get('p') ?? 'desk'
const routes: Record<string, { path: string; el: React.ReactNode; at: string }> = {
  desk: { path: '/reception/desk', el: <DeskPage />, at: '/reception/desk' },
  invitations: { path: '/reception/invitations', el: <InvitationsPage />, at: '/reception/invitations?add=1' },
  members: { path: '/reception/members', el: <ReceptionMembersPage />, at: '/reception/members' },
  payments: { path: '/reception/payments', el: <ReceptionPaymentsPage />, at: '/reception/payments' },
  rmore: { path: '/reception/more', el: <ReceptionMorePage />, at: '/reception/more' },
  messages: { path: '/reception/messages', el: <MessagesPage />, at: '/reception/messages' },
  templates: { path: '/reception/templates', el: <TemplatesPage />, at: '/reception/templates' },
  home: { path: '/trainer/home', el: <TrainerHome />, at: '/trainer/home' },
  clients: { path: '/trainer/clients', el: <TrainerClients />, at: '/trainer/clients' },
  client: { path: '/trainer/clients/:memberId', el: <ClientDetailPage />, at: '/trainer/clients/m0' },
  workouts: { path: '/trainer/workouts', el: <TrainerWorkouts />, at: '/trainer/workouts' },
  newworkout: { path: '/trainer/workouts/new', el: <NewWorkout />, at: '/trainer/workouts/new' },
  schedule: { path: '/trainer/schedule', el: <TrainerSchedule />, at: '/trainer/schedule' },
}
const r = routes[page]

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={qc}>
    <AuthProvider>
      <MemoryRouter initialEntries={[r.at]}>
        <Routes>
          <Route path={r.path} element={<div className="relative mx-auto min-h-dvh max-lg:[&>:first-child]:pr-14 max-lg:[&>*:has(>h1)]:pr-14 max-w-3xl px-4 pb-28 pt-4 lg:max-w-6xl lg:px-12 lg:pt-10">{r.el}<NotificationBell to="/x" unread={2} /></div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  </QueryClientProvider>,
)
