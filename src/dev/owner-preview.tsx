import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import '../index.css'
import { NotificationBell } from '@/components/shared/NotificationBell'
import Dashboard from '@/features/owner/DashboardPage'
import MembersPage from '@/features/owner/MembersPage'
import MemberDetailPage from '@/features/owner/MemberDetailPage'
import PaymentsPage from '@/features/owner/PaymentsPage'
import TrainersPage from '@/features/owner/TrainersPage'
import EquipmentPage from '@/features/owner/EquipmentPage'
import DevicesPage from '@/features/owner/DevicesPage'
import AttendancePage from '@/features/owner/AttendancePage'
import { mondayOf, addDays, todayIst } from '@/features/owner/ist'
import EquipmentDetailPage from '@/features/owner/EquipmentDetailPage'
import OwnerComplaintsPage from '@/features/owner/ComplaintsPage'
import RegistrationsPage from '@/features/owner/RegistrationsPage'
import InvitationsPage from '@/features/owner/InvitationsPage'
import { PlansPage, TeamPage } from '@/features/owner/SmallPages'
import GroupsPage from '@/features/owner/GroupsPage'
import DeletedMembersPage from '@/features/owner/DeletedMembersPage'
import ClosuresPage from '@/features/owner/ClosuresPage'
import ServicePlansPage from '@/features/owner/billing/ServicePlansPage'
import ReportsPage from '@/features/owner/reports/ReportsPage'
import OwnerLayout from '@/features/owner/OwnerLayout'
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider'
const Gate = ({ children }: { children: React.ReactNode }) => (useAuth().loading ? null : <>{children}</>)

// Scratch harness (not shipped, not in git): the real owner pages with a hand-filled query cache so layout can be looked at signed out.
const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
const MID = '57a07d2b-3ccc-4254-baef-8ead5408bb56'
const iso = (daysAgo: number, h: number, m = 0) => {
  const d = new Date(Date.now() - daysAgo * 86_400_000)
  d.setUTCHours(h - 6, m - 30 + 60, 0, 0)
  return d.toISOString()
}
qc.setQueryData(['owner', 'overview'], { members: 573, trainers: 4, activeSubs: 540, expiring: 31, pendingRegs: 2, openComplaints: 3, openIssues: 2, plans: 3, occupancy: 25, capacity: 30, revenue: 612400 })
qc.setQueryData(['owner', 'utilization', 30], Array.from({ length: 24 }, (_, h) => ({ hour: h, avg_people: h < 5 ? 0 : [3, 9, 17, 12, 7, 5, 4, 3, 4, 6, 9, 15, 22, 25, 21, 13, 7, 3, 1][h - 5] ?? 0, peak_people: 20 })))
qc.setQueryData(['owner', 'revenue-series', 'month', 1], [{ bucket: '2026-11-01', revenue: 184500, repair_cost: 4200, payments: 61 }])
qc.setQueryData(['owner', 'revenue-series', 'month', 12], Array.from({ length: 12 }, (_, i) => ({ bucket: `2026-${String(i + 1).padStart(2, '0')}-01`, revenue: 90000 + i * 9000, repair_cost: 0, payments: 40 })))
qc.setQueryData(['owner', 'movement', 'month', 1], [{ bucket: '2026-11-01', new_members: 92, renewals: 40, ended: 20, churned: 6, churn_rate: 30 }])
qc.setQueryData(['owner', 'movement', 'month', 12], Array.from({ length: 12 }, (_, i) => ({ bucket: `2026-${String(i + 1).padStart(2, '0')}-01`, new_members: 30 + i, renewals: 50 + i * 2, ended: 24, churned: 6 + (i % 3), churn_rate: 25 + i })))
qc.setQueryData(['owner', 'avg-visit', 30], { avg_minutes: 62.4, sessions: 840, visits_per_day: 28.1 })
const names = ['Aarav Mehta', 'Diya Shah', 'Kabir Rao', 'Meera Iyer', 'Rohan Das']
qc.setQueryData(['owner', 'visit-stats', 30], names.map((n, i) => ({ member_user_id: i === 0 ? MID : `m${i}`, full_name: n, email: `${n.split(' ')[0].toLowerCase()}@example.com`, visits: 24 - i * 4, days_visited: 20 - i * 3, total_minutes: 1500 - i * 260, avg_minutes: 62, max_visits_in_day: i < 2 ? 2 : 1, multi_visit_days: i < 2 ? 3 : 0, last_visit: iso(i, 18) })))
qc.setQueryData(['owner', 'members'], names.map((_, i) => ({ user_id: i === 0 ? MID : `m${i}`, role: 'MEMBER', status: 'ACTIVE', subscription: { member_user_id: 'x', plan_name_snapshot: 'Monthly', status: 'ACTIVE', end_date: '2026-12-07', created_at: '2026-11-07' } })))
qc.setQueryData(['owner', 'sessions'], [{ id: 's0', member_user_id: 'm1', check_in: iso(0, 7), check_out: null, status: 'ACTIVE' }])
qc.setQueryData(['owner', 'directory'], new Map(names.map((n, i) => [i === 0 ? MID : `m${i}`, { id: i === 0 ? MID : `m${i}`, full_name: n, email: `${n.split(' ')[0].toLowerCase()}@example.com`, phone: null }])))
qc.setQueryData(['owner', 'payments'], names.map((_, i) => ({ id: `p${i}`, member_user_id: i === 0 ? MID : `m${i}`, amount: 1500 - i * 200, payment_method: 'UPI', status: i === 3 ? 'PENDING' : 'SUCCESS', paid_at: iso(i, 11), created_at: iso(i, 11), provider_reference: null })))
const visits = [[0, 6, 7], [0, 18, 19], [1, 7, 8], [2, 18, 19.5], [3, 6, 7], [3, 19, 20], [5, 9, 10.5]].map(([d, a, b], i) => ({ id: `v${i}`, check_in: iso(d, a), check_out: iso(d, b), status: 'COMPLETED' }))
qc.setQueriesData({ queryKey: ['owner', 'member-sessions'] }, visits)
for (const k of [1, 2]) void k
qc.setQueryDefaults(['owner', 'member-sessions'], { staleTime: Infinity })
qc.setQueryData(['owner', 'trainer-stats', 30], [
  { trainer_user_id: 't1', display_name: 'Vikram Singh', margin_percent: 20, active_clients: 14, clients_with_plan: 12, clients_renewed: 9, clients_lapsed: 2, client_visits: 188, avg_visits_per_client: 13.4, membership_revenue: 21000, pt_fee_monthly: 42000, owner_cut: 8400, trainer_pay: 33600 },
])
qc.setQueryData(['owner', 'trainer-clients'], [{ id: 'l1', trainer_user_id: 't1', member_user_id: 'm1', monthly_fee: 3000, started_on: '2026-10-01', status: 'ACTIVE' }])
qc.setQueryData(['owner', 'equipment'], {
  equipment: ['Treadmill', 'Olympic Barbell', 'Adjustable Dumbbells', 'Cable Crossover Machine', 'Leg Press', 'Rowing Machine'].map((n, i) => ({ id: `e${i}`, name: n, category: i === 0 || i === 5 ? 'Cardio' : 'Strength', status: i === 5 ? 'MAINTENANCE' : 'AVAILABLE', is_public: true })),
  issues: [{ id: 'i1', equipment_id: 'e5', title: 'Chain slipping', priority: 'HIGH', status: 'OPEN', created_at: iso(1, 10) }],
})
qc.setQueryData(['owner', 'equipment-detail', 'e5'], {
  equipment: { id: 'e5', name: 'Rowing Machine', category: 'Cardio', brand: 'Generic', model: 'RW-5', public_description: 'A flywheel rower that works legs, back and arms together. Used for full-body conditioning and intervals, with a smooth low-impact motion.', status: 'MAINTENANCE', is_public: true, created_at: iso(5, 9) },
  issues: [
    { id: 'i1', title: 'Chain slipping', description: 'Slips under load after about 10 minutes.', priority: 'HIGH', status: 'OPEN', repair_cost: null, resolution_note: null, resolved_at: null, created_at: iso(1, 10) },
    { id: 'i0', title: 'Seat wobble', description: null, priority: 'LOW', status: 'RESOLVED', repair_cost: 850, resolution_note: null, resolved_at: iso(3, 10), created_at: iso(6, 10) },
  ],
  costs: [
    { id: 'c1', kind: 'MAINTENANCE', amount: 2500, incurred_on: '2026-11-10', note: 'Belt service' },
    { id: 'c2', kind: 'PARTS', amount: 1200, incurred_on: '2026-11-02', note: null },
  ],
})
qc.setQueryData(['owner', 'member-recent', MID, 90], visits.concat(visits).map((v) => ({ check_in: v.check_in })))

{
  const mon = mondayOf(todayIst()); const sun = addDays(mon, 6)
  const sess = Array.from({ length: 14 }, (_, i) => ({ id: `a${i}`, member_user_id: i % 5 === 4 ? 't1' : `m${i % 4}`, check_in: iso(i % 3, 6 + (i % 10)), check_out: i === 0 ? null : iso(i % 3, 7 + (i % 10), 15), status: i === 3 ? 'MANUALLY_CLOSED' : 'COMPLETED' }))
  qc.setQueryData(['owner', 'sessions-range', mon, sun, 500], sess)
  qc.setQueryData(['owner', 'event-log-range', mon, sun, 500], sess.slice(0, 6).map((s, i) => ({ id: `e${i}`, received_at: s.check_in, device_timestamp: s.check_in, device_name: 'Front door', event_type: i % 2 ? 'EXIT' : 'ENTRY', device_member_identifier: String(100 + i), member_name: i === 2 ? null : names[i % 5], member_email: null, processing_status: i === 2 ? 'REJECTED' : 'PROCESSED', rejection_reason: i === 2 ? 'unknown_member_identifier' : null })))
  qc.setQueryData(['owner', 'staff'], [{ user_id: 't1', role: 'TRAINER', status: 'ACTIVE', created_at: iso(30, 9) }])
  qc.setQueryData(['owner', 'devices'], [{ id: 'd1', device_name: 'Front door', device_identifier: 'x', status: 'ACTIVE', created_at: iso(30, 9), last_heartbeat_at: iso(0, 9), last_sequence_number: 1 }])
}
qc.setQueryData(['owner', 'expense-list', '2026-11-01', '2026-11-30'], [
  { source: 'EXPENSE', id: 'x1', category: 'Electricity', amount: 6800, incurred_on: '2026-11-18', note: null, equipment_id: null, equipment_name: null },
  { source: 'EXPENSE', id: 'x2', category: 'AC service', amount: 2500, incurred_on: '2026-11-12', note: 'Both units', equipment_id: null, equipment_name: null },
  { source: 'REPAIR', id: 'x3', category: 'Equipment repair', amount: 1700, incurred_on: '2026-11-06', note: 'Belt replaced', equipment_id: 'e1', equipment_name: 'Treadmill' },
])
qc.setQueryData(['owner', 'payments-range', '2026-11-01', '2026-11-30'], [
  { id: 'p1', member_user_id: 'm1', amount: 1500, payment_method: 'UPI', status: 'SUCCESS', paid_at: '2026-11-20T10:00:00Z', created_at: '2026-11-20T10:00:00Z', provider_reference: null },
  { id: 'p2', member_user_id: 'm2', amount: 4000, payment_method: 'CASH', status: 'SUCCESS', paid_at: '2026-11-15T10:00:00Z', created_at: '2026-11-15T10:00:00Z', provider_reference: null },
])
qc.setQueryData(['owner', 'devices'], [
  { id: 'd1', device_name: 'Front door', device_identifier: 'door-1', status: 'ACTIVE', created_at: iso(30, 9), last_heartbeat_at: new Date(Date.now() - 120000).toISOString(), last_sequence_number: 63 },
  { id: 'd2', device_name: 'Back gate', device_identifier: 'gate-2', status: 'ACTIVE', created_at: iso(30, 9), last_heartbeat_at: iso(3, 9), last_sequence_number: 5 },
  { id: 'd3', device_name: 'Test reader', device_identifier: 'test', status: 'REVOKED', created_at: iso(30, 9), last_heartbeat_at: null, last_sequence_number: 0 },
])
qc.setQueryData(['owner', 'event-log-range', todayIst(), todayIst(), 500], [{ id: 'z1', device_timestamp: new Date(Date.now() - 180000).toISOString(), device_name: 'Front door', processing_status: 'PROCESSED', event_type: 'ENTRY' }, { id: 'z2', device_timestamp: iso(0, 8), device_name: 'Front door', processing_status: 'REJECTED', event_type: 'ENTRY' }])
qc.setQueryData(['owner', 'device-settings'], { enforce_membership_expiry: false, linked_without_active_membership: 19, linked_people: 120 })
qc.setQueryData(['owner', 'enrollment-queue'], [
  { id: 'q1', status: 'CLAIMED', queue_position: 1, display_name: 'Diya Shah', member_user_id: 'm1', fingerprint_id: null, device_name: 'Front door' },
  { id: 'q2', status: 'QUEUED', queue_position: 2, display_name: 'Kabir Rao', member_user_id: 'm2', fingerprint_id: null, device_name: null },
])
qc.setQueryData(['owner', 'device-mappings'], names.map((n, i) => ({ id: `mp${i}`, is_active: true, device_member_identifier: String(12 + i * 37), member_name: n, member_email: null, device_name: 'Front door' })))
qc.setQueryData(['staff', 'directory', false], names.map((n, i) => ({ user_id: i === 0 ? MID : `m${i}`, full_name: n, phone: '+9198765432' + String(10 + i), email: null, date_of_birth: null, avatar_path: null, member_class: i === 3 ? 'EXPIRED' : i === 4 ? 'INACTIVE' : 'ACTIVE', sub_status: i === 3 ? 'EXPIRED' : i === 4 ? null : 'ACTIVE', sub_plan: i === 4 ? null : 'Monthly', sub_end: i === 4 ? null : '2026-12-0' + (i + 1), group_ids: [], deleted_at: null })))

const cx = ['PRIVATE', 'COMMUNITY_PENDING', 'COMMUNITY']
qc.setQueryData(['owner', 'complaints'], names.map((_, i) => ({ id: `cm${i}`, title: ['AC not cooling in the cardio area', 'Locker 14 lock is broken', 'Music too loud', 'Showers cold', 'Treadmill 2 belt'][i], category: ['FACILITY', 'EQUIPMENT', 'OTHER', 'FACILITY', 'EQUIPMENT'][i], status: i === 0 ? 'SUBMITTED' : i === 1 ? 'IN_PROGRESS' : 'RESOLVED', visibility: cx[i % 3], created_by: i === 0 ? MID : `m${i}`, created_at: iso(i * 3, 10) })))
qc.setQueryData(['owner', 'registrations'], [
  { id: 'r1', full_name: 'Neha Kulkarni', email: 'neha@example.com', submitted_at: iso(0, 9), status: 'PENDING_REVIEW', provisioning_status: 'NOT_STARTED', invitation_id: 'inv1', rejection_reason: null },
  { id: 'r2', full_name: 'Sameer Joshi', email: null, submitted_at: iso(2, 9), status: 'APPROVED', provisioning_status: 'COMPLETED', invitation_id: 'inv2', rejection_reason: null },
  { id: 'r3', full_name: 'Tara Nair', email: 'tara@example.com', submitted_at: iso(5, 9), status: 'REJECTED', provisioning_status: 'NOT_STARTED', invitation_id: 'inv3', rejection_reason: 'Duplicate form' },
])
qc.setQueryData(['owner', 'reservations'], [{ invitation_id: 'inv2', fingerprint_id: 41, status: 'ENROLLED' }])
qc.setQueryData(['owner', 'invitations'], [
  { id: 'iv1', intended_name: 'Neha Kulkarni', status: 'ACTIVE', expires_at: new Date(Date.now() + 86400000).toISOString() },
  { id: 'iv2', intended_name: 'Sameer Joshi', status: 'REDEEMED', expires_at: iso(2, 9) },
  { id: 'iv3', intended_name: 'Tara Nair', status: 'REVOKED', expires_at: iso(4, 9) },
])
qc.setQueryData(['owner', 'plans'], [
  { id: 'pl1', name: 'Monthly', price: 1500, duration_days: 30, is_active: true },
  { id: 'pl2', name: 'Quarterly', price: 4000, duration_days: 90, is_active: true },
  { id: 'pl3', name: 'Old yearly', price: 12000, duration_days: 365, is_active: false },
])
qc.setQueryData(['staff', 'plans'], [{ id: 'pl1', name: 'Monthly', price: 1500, duration_days: 30 }, { id: 'pl2', name: 'Quarterly', price: 4000, duration_days: 90 }])
qc.setQueryData(['staff', 'groups'], [{ id: 'g1', name: 'Morning batch' }, { id: 'g2', name: 'Weekend crew' }])
qc.setQueryData(['billing', 'service-plans', false], [{ id: 'sp1', name: 'Personal training (monthly)', kind: 'PERSONAL_TRAINING', price: 6000, duration_days: 30, is_active: true }, { id: 'sp2', name: 'Diet chart', kind: 'SERVICE', price: 500, duration_days: null, is_active: true }])
qc.setQueryData(['staff', 'directory', true], [
  ...names.map((n, i) => ({ user_id: i === 0 ? MID : `m${i}`, full_name: n, phone: '+91987654321' + i, email: `${n.split(' ')[0].toLowerCase()}@example.com`, date_of_birth: '1994-03-12', avatar_path: null, member_class: i === 3 ? 'EXPIRED' : 'ACTIVE', sub_status: 'ACTIVE', sub_plan: 'Monthly', sub_end: '2026-12-05', group_ids: i === 0 ? ['g1'] : [], deleted_at: null })),
  { user_id: 'd1', full_name: 'Old Member', phone: '+919876500000', email: null, date_of_birth: null, avatar_path: null, member_class: 'DELETED', sub_status: null, sub_plan: null, sub_end: null, group_ids: [], deleted_at: iso(9, 9) },
])
qc.setQueryData(['staff', 'subscriptions', MID], [
  { id: 's1', plan_name_snapshot: 'Monthly', status: 'ACTIVE', start_date: '2026-11-07', end_date: '2026-12-06', final_amount: 1500, notes: 'Paid at desk' },
  { id: 's2', plan_name_snapshot: 'Quarterly', status: 'EXPIRED', start_date: '2026-07-01', end_date: '2026-09-29', final_amount: 4000, notes: null },
])
qc.setQueryData(['staff', 'payments', MID], [
  { id: 'py1', amount: 1500, payment_method: 'UPI', status: 'SUCCESS', paid_at: iso(2, 11), created_at: iso(2, 11), provider_reference: 'UTR12345', refunds: [{ id: 'rf1', amount: 300, status: 'PENDING', reason: 'Overcharged' }] },
  { id: 'py2', amount: 4000, payment_method: 'CASH', status: 'SUCCESS', paid_at: iso(60, 11), created_at: iso(60, 11), provider_reference: null, refunds: [] },
])
qc.setQueryData(['billing', 'member-invoices', MID], [
  { id: 'b1', invoice_number: 'INV-0042', status: 'DUE', total: 6000, amount_paid: 2000, due_on: '2026-11-30', issued_on: '2026-11-10', void_reason: null, invoice_lines: [{ line_kind: 'PERSONAL_TRAINING' }] },
  { id: 'b2', invoice_number: 'INV-0031', status: 'PAID', total: 1500, amount_paid: 1500, due_on: '2026-11-07', issued_on: '2026-11-07', void_reason: null, invoice_lines: [{ line_kind: 'MEMBERSHIP' }] },
])
qc.setQueryData(['staff', 'trainers'], [{ user_id: 't1', display_name: 'Vikram Singh', active_clients: 14 }])
qc.setQueryData(['staff', 'member-trainers', MID], [{ id: 'tl1', trainer_user_id: 't1', started_on: '2026-10-01', monthly_fee: 3000 }])
qc.setQueryData(['closures', '2026-11-01', '2026-11-30'], new Map([['2026-11-12', 'Diwali'], ['2026-11-26', null]]))
qc.setQueryData(['owner', 'daily-snapshot', todayIst()], { day: todayIst(), visits: 41, members_visited: 36, collected: 12500, payments: 8, refunds: 0, new_memberships: 3, expenses: 1800 })
const page = new URLSearchParams(location.search).get('p') ?? 'dashboard'
const routes: Record<string, { path: string; el: React.ReactNode; at: string }> = {
  dashboard: { path: '/owner/dashboard', el: <Dashboard />, at: '/owner/dashboard' },
  members: { path: '/owner/members', el: <MembersPage />, at: '/owner/members' },
  member: { path: '/owner/members/:id', el: <MemberDetailPage />, at: `/owner/members/${MID}` },
  payments: { path: '/owner/payments', el: <PaymentsPage />, at: '/owner/payments?period=month' },
  expenses: { path: '/owner/payments', el: <PaymentsPage />, at: '/owner/payments?period=month&tab=expenses' },
  trainers: { path: '/owner/trainers', el: <TrainersPage />, at: '/owner/trainers' },
  equipment: { path: '/owner/equipment', el: <EquipmentPage />, at: '/owner/equipment' },
  attendance: { path: '/owner/attendance', el: <AttendancePage />, at: '/owner/attendance' + (new URLSearchParams(location.search).get('qs') ?? '') },
  devices: { path: '/owner/devices', el: <DevicesPage />, at: '/owner/devices' + (new URLSearchParams(location.search).get('qs') ?? '') },
  complaints: { path: '/owner/complaints', el: <OwnerComplaintsPage />, at: '/owner/complaints' },
  registrations: { path: '/owner/registrations', el: <RegistrationsPage />, at: '/owner/registrations' },
  invitations: { path: '/owner/invitations', el: <InvitationsPage />, at: '/owner/invitations' + (new URLSearchParams(location.search).get('qs') ?? '') },
  plans: { path: '/owner/plans', el: <PlansPage />, at: '/owner/plans' },
  team: { path: '/owner/team', el: <TeamPage />, at: '/owner/team' },
  groups: { path: '/owner/groups', el: <GroupsPage />, at: '/owner/groups' },
  deleted: { path: '/owner/members/deleted', el: <DeletedMembersPage />, at: '/owner/members/deleted' },
  closures: { path: '/owner/closures', el: <ClosuresPage />, at: '/owner/closures' },
  services: { path: '/owner/services', el: <ServicePlansPage />, at: '/owner/services' },
  reports: { path: '/owner/reports', el: <ReportsPage />, at: '/owner/reports' + (new URLSearchParams(location.search).get('qs') ?? '') },
  detail: { path: '/owner/equipment/:id', el: <EquipmentDetailPage />, at: '/owner/equipment/e5' },
}
if (page === 'layout') {
  // Fake signed-in owner (same trick as member-preview) so the real OwnerLayout renders.
  localStorage.setItem('sb-lwefplxpreykiqqrttul-auth-token', JSON.stringify({
    access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: Math.floor(Date.now() / 1000) + 99999999,
    user: { id: 'owner-preview', aud: 'authenticated', email: 'owner@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  }))
  qc.setQueryData(['auth', 'roles', 'owner-preview'], ['OWNER'])
}
const r = page === 'layout' ? { path: '/x-unused', el: null, at: '/owner/shell' } : routes[page]

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={qc}>
    <MemoryRouter initialEntries={[r.at]}>
      <Routes>
        {/* ?p=layout: the real owner shell (rail + More menu) around the dashboard */}
        <Route path="/owner" element={<AuthProvider><Gate><OwnerLayout /></Gate></AuthProvider>}>
          <Route path="shell" element={<Dashboard />} />
        </Route>
        <Route path={r.path} element={<div className="relative mx-auto min-h-dvh max-lg:[&>:first-child]:pr-14 max-w-3xl px-4 pb-28 pt-4 lg:max-w-7xl lg:px-12 lg:pt-10">{r.el}<NotificationBell to="/x" unread={2} /></div>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)
