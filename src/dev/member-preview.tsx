import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import '../index.css'

// Scratch harness (not shipped): the real member + public pages with a hand-filled query cache, signed out of the real backend.
// A fake (never-expiring) session is planted before the Supabase client loads so useUserId() works. Nothing here reaches production data.
const MID = '57a07d2b-3ccc-4254-baef-8ead5408bb56'
// Keep the real login: the fake preview session is swapped in here and the real one is put back when the page closes.
{
  const KEY = 'sb-lwefplxpreykiqqrttul-auth-token'
  const cur = localStorage.getItem(KEY)
  if (cur && !cur.includes('"x.y.z"')) localStorage.setItem('preview-real-session', cur)
  addEventListener('pagehide', () => {
    const real = localStorage.getItem('preview-real-session')
    if (real) localStorage.setItem(KEY, real)
    else localStorage.removeItem(KEY)
  })
}
localStorage.setItem('sb-lwefplxpreykiqqrttul-auth-token', JSON.stringify({
  access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: Math.floor(Date.now() / 1000) + 99999999,
  user: { id: MID, aud: 'authenticated', email: 'diya.shah@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
}))

async function main() {
  const { default: MemberLayout } = await import('@/features/member/MemberLayout')
  const { AuthProvider, useAuth } = await import('@/features/auth/AuthProvider')
  const Gate = ({ children }: { children: React.ReactNode }) => (useAuth().loading ? null : <>{children}</>)
  const { ToastHost } = await import('@/components/shared/ToastHost')
  const { default: Dashboard } = await import('@/features/member/DashboardPage')
  const { default: Membership } = await import('@/features/member/MembershipPage')
  const { default: Occupancy } = await import('@/features/member/OccupancyPage')
  const { default: Workouts } = await import('@/features/member/WorkoutsPage')
  const { default: More } = await import('@/features/member/MorePage')
  const { default: Notifications } = await import('@/features/member/NotificationsPage')
  const { default: Attendance } = await import('@/features/member/AttendancePage')
  const { default: Trainer } = await import('@/features/member/TrainerPage')
  const { default: Profile } = await import('@/features/member/ProfilePage')
  const { default: Nutrition } = await import('@/features/nutrition/NutritionPage')
  const { default: Card } = await import('@/features/member/card/MemberCardPage')
  const { default: Complaints } = await import('@/features/member/complaints/ComplaintsPage')
  const { default: NewComplaint } = await import('@/features/member/complaints/NewComplaintPage')
  const { default: ComplaintDetail } = await import('@/features/member/complaints/ComplaintDetailPage')
  const { default: Progress } = await import('@/features/progress/ProgressView')
  const { MemberChatList } = await import('@/features/chat/ChatList')
  const { MemberChatThread } = await import('@/features/chat/ChatThread')
  const { MemberCommunityPage } = await import('@/features/community/CommunityFeed')
  const { default: PublicLayout } = await import('@/features/public/PublicLayout')
  const { default: PublicHome } = await import('@/features/public/HomePage')
  const { default: Plans } = await import('@/features/public/PlansPage')
  const { default: PTrainers } = await import('@/features/public/TrainersPage')
  const { default: PEquipment } = await import('@/features/public/EquipmentPage')
  const { default: Offers } = await import('@/features/public/OffersPage')
  const { todayIST } = await import('@/features/member/dates')

  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchInterval: false, refetchOnMount: false } } })
  const now = Date.now()
  const iso = (daysAgo: number, hIST: number, m = 0) => {
    const base = new Date(now - daysAgo * 86_400_000)
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(base)
    return new Date(`${ymd}T${String(hIST).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:30`).toISOString()
  }
  const today = todayIST()
  const k = (...a: unknown[]) => ['member', MID, ...a]
  const q = new URLSearchParams(location.search)

  qc.setQueryData(['auth', 'roles', MID], ['MEMBER'])
  qc.setQueryData(['public', 'profile'], { gym_name: 'Test Gym 1', description: 'A neighbourhood gym with free weights, cardio and a small functional area. Open 5am to 10pm.', address: '12 MG Road', city: 'Pune', state: 'MH', postal_code: '411001', public_phone: '+91 98765 43210', public_email: 'hello@testgym.in', website_url: null, logo_path: null, closed_weekdays: [6, 7], updated_at: '2026-01-01T00:00:00Z' })
  qc.setQueryData(k('profile'), { full_name: 'Diya Shah', email: 'diya.shah@example.com', phone: '+91 98765 43211' })
  qc.setQueryData(k('details'), { date_of_birth: '1998-04-12', avatar_path: null })
  qc.setQueryData(k('subscriptions'), [
    { id: 's1', plan_name_snapshot: 'Monthly', duration_days_snapshot: 30, final_amount: 1500, price_at_purchase: 1500, discount_amount: 0, start_date: '2026-11-08', end_date: q.get('sub') === 'ACTIVE' ? '2026-12-31' : '2026-12-07', status: q.get('sub') ?? 'ACTIVE', created_at: iso(13, 10) },
    { id: 's0', plan_name_snapshot: 'Monthly', duration_days_snapshot: 30, final_amount: 1500, price_at_purchase: 1500, discount_amount: 0, start_date: '2026-10-09', end_date: '2026-11-07', status: 'EXPIRED', created_at: iso(43, 10) },
  ])
  qc.setQueryData(k('payments'), [
    { id: 'p1', amount: 1500, payment_method: 'UPI', status: 'SUCCESS', paid_at: iso(13, 10), created_at: iso(13, 10) },
    { id: 'p2', amount: 1500, payment_method: 'CASH', status: 'SUCCESS', paid_at: iso(43, 10), created_at: iso(43, 10) },
    { id: 'p3', amount: 4000, payment_method: 'BANK_TRANSFER', status: 'PENDING', paid_at: null, created_at: iso(70, 10) },
    { id: 'p4', amount: 1500, payment_method: 'CARD', status: 'FAILED', paid_at: null, created_at: iso(75, 10) },
  ])
  qc.setQueryData(['health', MID], q.get('health') === 'none' ? null : {
    user_id: MID, occupation: 'Software engineer', emergency_name: 'Ravi Shah', emergency_phone: '+919876500000', joining_date: '2026-11-08',
    trainer_preference: null, training_experience: 'UNDER_6M', medical_conditions: ['THYROID'], medical_other: null, medication: 'Thyronorm 50 mcg',
    exercise_restrictions: null, previous_surgery: null, injury_history: 'Sprained left ankle, 2024', joint_pain: null, allergies: null,
    under_medical_supervision: false, medical_clearance: true, sleep_hours: 7, sleep_quality: 'AVERAGE', water_litres: 2.5, stress: 'MODERATE',
    activity: 'SEDENTARY', smoking: false, alcohol: false, diet: 'VEG', diet_other: null, sports: 'Badminton', goals: ['FAT_LOSS', 'STRENGTH'],
    target_weight_kg: 58, goal_timeline: '6 months', expectations: null, height_cm: 162, weight_kg: 64, bmi: 24.4, body_fat_pct: null,
    muscle_mass_kg: null, body_water_pct: null, visceral_fat: null, resting_pulse: 72, blood_pressure: '118/76', waist_cm: 78, abdomen_cm: null,
    hip_cm: 96, chest_cm: null, shoulder_cm: null, right_arm_cm: null, left_arm_cm: null, right_thigh_cm: null, left_thigh_cm: null,
    right_calf_cm: null, left_calf_cm: null, test_cardio: null, test_pushup: '12 knee push-ups', test_plank: '45 s', test_squat: null,
    test_flexibility: null, test_mobility: null, test_balance: null, consent_at: iso(34, 10), created_at: iso(34, 10), updated_at: iso(2, 10), updated_by: MID,
  })
  {
    const f = (id: string, name: string, kcal: number, p: number, c: number, fat: number) => ({ id, name, kcal, protein_g: p, carbs_g: c, fat_g: fat })
    qc.setQueryData(['nutrition', 'day', today], [
      { id: 'n1', meal: 'BREAKFAST', grams: 200, created_at: iso(0, 8), foods: f('f1', 'Oats with milk', 120, 5, 18, 3) },
      { id: 'n2', meal: 'LUNCH', grams: 150, created_at: iso(0, 13), foods: f('f2', 'Roti', 297, 9.6, 46, 7.4) },
      { id: 'n3', meal: 'LUNCH', grams: 200, created_at: iso(0, 13), foods: f('f3', 'Dal', 116, 7, 17, 2) },
    ])
    qc.setQueryData(['nutrition', 'report'], { id: 'r1', period_start: today, period_end: today, created_at: iso(0, 14), report_data: null,
      report: { summary: 'You ate about 1,000 kcal today, mostly from grains. Protein was on the lower side for your muscle gain goal.', observations: ['Protein 38 g, about a third of what a muscle gain goal usually needs.', 'No vegetables or fruit logged.'], suggestions: ['Add paneer, curd or eggs to lunch.', 'Have a fruit with breakfast.'], see_doctor: true } })
  }
  qc.setQueryData(['occupancy'], { current_occupancy: 18, updated_at: iso(0, 14, 5) })
  qc.setQueryData(['gym-capacity'], 30)
  qc.setQueryData(['trainers-present'], 2)
  qc.setQueryData(k('arrival-vote', today), q.get('vote') === 'none' ? null : { id: 'v1', expected_at: iso(0, 18, 0), status: 'PLANNED' })
  qc.setQueryData(['expected-arrivals', today], [{ hour_start: iso(0, 17), planned_count: 4 }, { hour_start: iso(0, 18), planned_count: 9 }, { hour_start: iso(0, 19), planned_count: 6 }])
  qc.setQueryData(k('appointments'), [
    { id: 'a1', starts_at: iso(-1, 7, 0), ends_at: iso(-1, 8, 0) },
    { id: 'a2', starts_at: iso(-3, 18, 30), ends_at: iso(-3, 19, 15) },
  ])
  const inside = q.get('inside') === '1'
  const visits = [
    ...(inside ? [{ id: 'v0', check_in: iso(0, 13, 10), check_out: null, status: 'ACTIVE' }] : []),
    { id: 'v1', check_in: iso(1, 18, 5), check_out: iso(1, 19, 10), status: 'COMPLETED' },
    { id: 'v2', check_in: iso(3, 7, 15), check_out: iso(3, 8, 0), status: 'COMPLETED' },
    { id: 'v3', check_in: iso(4, 18, 0), check_out: iso(4, 18, 12), status: 'COMPLETED' },
    { id: 'v4', check_in: iso(6, 6, 30), check_out: iso(6, 18, 30), status: 'MANUALLY_CLOSED' },
    { id: 'v5', check_in: iso(8, 19, 0), check_out: iso(8, 19, 40), status: 'COMPLETED' },
    { id: 'v6', check_in: iso(9, 17, 45), check_out: iso(9, 19, 20), status: 'COMPLETED' },
  ]
  qc.setQueryData(k('attendance'), visits)
  // Scratch-only year of visits for the activity calendar: most weekdays for a run, gaps elsewhere.
  qc.setQueryData(k('attendance', 'all-times'), [...visits, ...Array.from({ length: 330 }, (_, i) => i + 10).filter((i) => i % 7 !== 3 && (i < 40 || i % 3 === 0) && i % 11 !== 0).map((i) => ({ check_in: iso(i, 18), check_out: iso(i, 18 + Math.floor((20 + (i * 37) % 100) / 60), (20 + (i * 37) % 100) % 60), status: 'COMPLETED' }))])
  const [y, mo] = today.split('-').map(Number)
  const ms = (back: number) => new Date(Date.UTC(y, mo - 1 - back, 1)).toISOString().slice(0, 10)
  const addD = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  qc.setQueryData(k('attendance', 'range', ms(0), today), visits)
  qc.setQueryData(k('attendance', 'range', ms(1), addD(ms(0), -1)), visits.slice(2, 5).map((v, i) => ({ ...v, id: `o${i}`, check_in: iso(25 + i * 2, 18), check_out: iso(25 + i * 2, 19) })))
  qc.setQueryData(k('attendance', 'range', ms(2), today), visits)
  qc.setQueryData(k('notifications'), [
    { id: 'n1', title: 'Membership ending soon', body: 'Your Monthly plan ends on 7 Dec. Renew at the front desk.', data: null, read_at: null, created_at: iso(0, 9, 30) },
    { id: 'n2', title: 'New workout from Arjun', body: 'Leg day is ready. Open Workouts to confirm.', data: { link: '/member/workouts' }, read_at: null, created_at: iso(1, 17) },
    { id: 'n3', title: 'Payment received', body: 'We got your payment of Rs 1,500.', data: null, read_at: iso(12, 11), created_at: iso(13, 10, 5) },
    { id: 'n4', title: 'Gym closed on Sunday for Diwali', body: null, data: null, read_at: iso(20, 11), created_at: iso(21, 10) },
  ])
  qc.setQueryData(k('trainer'), { display_name: 'Arjun Mehta', experience_years: 6, bio: 'Strength and mobility coach. Focused on safe progress for beginners.', specializations: ['Strength', 'Mobility', 'Fat loss'], public_avatar_path: null })
  qc.setQueryData(k('workouts'), [
    { id: 'w1', title: 'Leg day', session_date: iso(1, 17), trainer_notes: 'Keep the back straight on squats.', workout_exercises: [{ id: 'e1', exercise_order: 1, exercise_name: 'Back squat', sets: 4, reps: 8, weight_kg: 50 }, { id: 'e2', exercise_order: 2, exercise_name: 'Leg press', sets: 3, reps: 12, weight_kg: 90 }, { id: 'e3', exercise_order: 3, exercise_name: 'Plank', sets: 3, reps: null, weight_kg: null }], workout_confirmations: [] },
    { id: 'w2', title: 'Push day', session_date: iso(4, 18), trainer_notes: null, workout_exercises: [{ id: 'e4', exercise_order: 1, exercise_name: 'Bench press', sets: 4, reps: 8, weight_kg: 40 }], workout_confirmations: [{ response: 'CONFIRMED', member_comment: null }] },
    { id: 'w3', title: 'Pull day', session_date: iso(7, 18), trainer_notes: null, workout_exercises: [{ id: 'e5', exercise_order: 1, exercise_name: 'Lat pulldown', sets: 3, reps: 12, weight_kg: 35 }], workout_confirmations: [{ response: 'DISPUTED', member_comment: 'Machine was down' }] },
  ])
  qc.setQueryData(k('complaints'), [
    { id: 'c1', category: 'EQUIPMENT', title: 'Treadmill 2 belt is slipping', status: 'IN_PROGRESS', visibility: 'PRIVATE', created_at: iso(2, 10) },
    { id: 'c2', category: 'FACILITY', title: 'Water cooler is empty most evenings', status: 'RESOLVED', visibility: 'COMMUNITY', created_at: iso(15, 10) },
    { id: 'c3', category: 'STAFF', title: 'Front desk was unavailable', status: 'SUBMITTED', visibility: 'PRIVATE', created_at: iso(0, 8) },
  ])
  qc.setQueryData(k('complaint', 'c1'), { id: 'c1', category: 'EQUIPMENT', title: 'Treadmill 2 belt is slipping', description: 'The belt slips when I run above 8 km/h. It has been like this for a week.', status: 'IN_PROGRESS', visibility: 'PRIVATE', created_by: MID, created_at: iso(2, 10), resolved_at: null })
  qc.setQueryData(k('complaint', 'c1', 'comments'), [{ id: 'm1', comment: 'Thanks, our technician will look at it tomorrow.', created_by: 'staff1', created_at: iso(1, 12) }, { id: 'm2', comment: 'Great, thank you!', created_by: MID, created_at: iso(1, 13) }])
  qc.setQueryData(['chat', MID, 'list'], [{ can_send: true, conversation_id: 'cv1', last_at: iso(0, 11), last_body: 'See you at 6 pm, bring your belt for the deadlift session and a towel.', other_name: 'Arjun Mehta', other_user_id: 't1', unread_count: 2 }])
  qc.setQueryData(['chat', MID, 'thread', 'cv1'], [
    { id: 'x1', sender_user_id: 't1', body: 'Hi Diya, how was the leg day?', created_at: iso(1, 18), deleted_at: null },
    { id: 'x2', sender_user_id: MID, body: 'Tough but good. Knees felt fine.', created_at: iso(1, 18, 20), deleted_at: null },
    { id: 'x3', sender_user_id: 't1', body: 'See you at 6 pm, bring your belt.', created_at: iso(0, 11), deleted_at: null },
  ])
  qc.setQueryData(['community', MID, 'feed'], [
    { id: 'f1', audience: 'ALL', author_label: 'Gym team', body: 'The gym is closed on Sunday 24 Nov for Diwali. Regular hours resume Monday.', expires_at: iso(-3, 10), i_voted: false, post_type: 'ANNOUNCEMENT', published_at: iso(0, 9), title: 'Closed Sunday', vote_count: 0 },
    { id: 'f2', audience: 'ALL', author_label: 'Member', body: 'Found a black water bottle near the squat rack.', expires_at: null, i_voted: false, post_type: 'LOST_FOUND', published_at: iso(2, 19), title: 'Water bottle found', vote_count: 0 },
  ])
  qc.setQueryData(['community', MID, 'mine'], [{ id: 'mp1', post_type: 'COMMUNITY', status: 'PENDING_REVIEW', title: 'Anyone for a Sunday run?', created_at: iso(0, 8) }])
  qc.setQueryData(['progress', MID], [
    { id: 'b1', member_user_id: MID, recorded_by: 't1', measured_on: addD(today, -50), weight_kg: 68.4, waist_cm: 82, chest_cm: 95, bicep_cm: 30, leg_cm: 54, mid_abs_cm: 84, created_at: iso(50, 10) },
    { id: 'b2', member_user_id: MID, recorded_by: MID, measured_on: addD(today, -22), weight_kg: 66.9, waist_cm: 80, chest_cm: 95, bicep_cm: 31, leg_cm: 55, mid_abs_cm: 82, created_at: iso(22, 10) },
    { id: 'b3', member_user_id: MID, recorded_by: MID, measured_on: addD(today, -9), weight_kg: 65.8, waist_cm: null, chest_cm: null, bicep_cm: null, leg_cm: null, mid_abs_cm: null, created_at: iso(9, 10) },
  ])
  qc.setQueryData(k('card'), { end_date: '2026-12-07', full_name: 'Diya Shah', gym_name: 'Test Gym 1', member_no: '1042', plan_name: 'Monthly', subscription_status: 'ACTIVE' })
  qc.setQueryData(['public', 'plans'], [
    { id: 'pl1', name: 'Monthly', description: 'Full gym access, one month.', duration_days: 30, price: 1500 },
    { id: 'pl2', name: 'Quarterly', description: 'Three months, save 10 percent.', duration_days: 90, price: 4000 },
    { id: 'pl3', name: 'Annual', description: null, duration_days: 365, price: 14000 },
  ])
  qc.setQueryData(['public', 'trainers'], [
    { public_id: 'pt1', display_name: 'Arjun Mehta', bio: 'Strength and mobility coach. Focused on safe progress for beginners.', experience_years: 6, specializations: ['Strength', 'Mobility', 'Fat loss'], verified_qualifications: ['ACE Certified', 'First Aid'] },
    { public_id: 'pt2', display_name: 'Neha Rao', bio: null, experience_years: 3, specializations: ['Yoga'], verified_qualifications: [] },
  ])
  qc.setQueryData(['public', 'trainer-results', 'pt1'], [{ label: 'Client A', weeks: 8, weight_change: -4.2, waist_change: -5, chest_change: null, bicep_change: null }, { label: 'Client B', weeks: 12, weight_change: -6.1, waist_change: -7, chest_change: 1, bicep_change: 1.5 }])
  qc.setQueryData(['public', 'trainer-results', 'pt2'], [])
  qc.setQueryData(['public', 'equipment'], [
    { id: 'q1', name: 'Treadmill', category: 'Cardio', brand: 'Cosco', model: 'T-900', public_description: 'Motorised, 0 to 18 km/h.', status: 'ACTIVE', image_path: null },
    { id: 'q2', name: 'Cable crossover', category: 'Strength', brand: null, model: null, public_description: null, status: 'MAINTENANCE', image_path: null },
    { id: 'q3', name: 'Dumbbell rack', category: 'Free weights', brand: null, model: null, public_description: '2 to 40 kg.', status: 'ACTIVE', image_path: null },
  ])
  qc.setQueryData(['public', 'offers'], [
    { id: 'o1', title: 'Diwali offer: 15% off quarterly', body: 'Join or renew a quarterly plan before 30 Nov.', published_at: iso(1, 9), expires_at: iso(-9, 9) },
    { id: 'o2', title: 'Bring a friend', body: null, published_at: iso(5, 9), expires_at: null },
  ])

  const page = q.get('p') ?? '/member/dashboard'
  const pub = page.startsWith('/public')
  const M = (path: string, el: React.ReactNode) => <Route key={path} path={path} element={el} />
  createRoot(document.getElementById('root')!).render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <Gate><MemoryRouter initialEntries={[page.replace('/public', '') || '/']}>
          <Routes>
            {pub ? (
              <Route element={<PublicLayout />}>
                <Route path="/" element={<PublicHome />} />
                <Route path="/plans" element={<Plans />} />
                <Route path="/trainers" element={<PTrainers />} />
                <Route path="/equipment" element={<PEquipment />} />
                <Route path="/offers" element={<Offers />} />
              </Route>
            ) : (
              <Route path="/member" element={<MemberLayout />}>
                {M('dashboard', <Dashboard />)}{M('membership', <Membership />)}{M('occupancy', <Occupancy />)}{M('workouts', <Workouts />)}
                {M('more', <More />)}{M('notifications', <Notifications />)}{M('attendance', <Attendance />)}{M('trainer', <Trainer />)}
                {M('progress', <Progress />)}{M('chat', <MemberChatList />)}{M('chat/:id', <MemberChatThread />)}{M('community', <MemberCommunityPage />)}
                {M('complaints', <Complaints />)}{M('complaints/new', <NewComplaint />)}{M('complaints/:id', <ComplaintDetail />)}
                {M('profile', <Profile />)}{M('card', <Card />)}{M('nutrition', <Nutrition />)}
              </Route>
            )}
          </Routes>
        </MemoryRouter></Gate>
        <ToastHost />
      </AuthProvider>
    </QueryClientProvider>,
  )
}
main()
