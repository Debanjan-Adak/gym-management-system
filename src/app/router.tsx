import { createBrowserRouter, Navigate, Outlet } from 'react-router'
import { NotAvailable } from '@/components/shared/NotAvailable'
import { NotFoundPage, RouteError } from '@/components/shared/ErrorPages'
import { OfflineBanner } from '@/components/shared/OfflineBanner'
import { PageSkeleton } from '@/components/shared/Skeleton'
import { ToastHost } from '@/components/shared/ToastHost'
import { RedirectIfSignedIn, RequireRole } from '@/features/auth/guards'

const Root = () => (
  <>
    <OfflineBanner />
    <ToastHost />
    <Outlet />
  </>
)

// Each role area is lazy-loaded so a member never downloads owner code.
export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <PageSkeleton />,
    children: [
      {
        lazy: async () => ({ Component: (await import('@/features/public/PublicLayout')).default }),
        children: [
          { path: '/', lazy: async () => ({ Component: (await import('@/features/public/HomePage')).default }) },
          { path: '/plans', lazy: async () => ({ Component: (await import('@/features/public/PlansPage')).default }) },
          { path: '/trainers', lazy: async () => ({ Component: (await import('@/features/public/TrainersPage')).default }) },
          { path: '/equipment', lazy: async () => ({ Component: (await import('@/features/public/EquipmentPage')).default }) },
          { path: '/offers', lazy: async () => ({ Component: (await import('@/features/public/OffersPage')).default }) },
        ],
      },
      {
        element: <RedirectIfSignedIn />,
        children: [{ path: '/login', lazy: async () => ({ Component: (await import('@/features/auth/LoginPage')).default }) }],
      },
      { path: '/register/:token', lazy: async () => ({ Component: (await import('@/features/registration/RegisterPage')).default }) },
      { path: '/forgot-password', lazy: async () => ({ Component: (await import('@/features/auth/ForgotPasswordPage')).default }) },
      { path: '/reset-password', lazy: async () => ({ Component: (await import('@/features/auth/ResetPasswordPage')).default }) },
      { path: '/no-access', lazy: async () => ({ Component: (await import('@/features/auth/NoAccessPage')).default }) },
      {
        element: <RequireRole role="MEMBER" />,
        children: [
          {
            path: '/member',
            lazy: async () => ({ Component: (await import('@/features/member/MemberLayout')).default }),
            children: [
              { index: true, element: <Navigate to="dashboard" replace /> },
              { path: 'dashboard', lazy: async () => ({ Component: (await import('@/features/member/DashboardPage')).default }) },
              { path: 'membership', lazy: async () => ({ Component: (await import('@/features/member/MembershipPage')).default }) },
              { path: 'occupancy', lazy: async () => ({ Component: (await import('@/features/member/OccupancyPage')).default }) },
              { path: 'workouts', lazy: async () => ({ Component: (await import('@/features/member/WorkoutsPage')).default }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/member/MorePage')).default }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'attendance', lazy: async () => ({ Component: (await import('@/features/member/AttendancePage')).default }) },
              { path: 'trainer', lazy: async () => ({ Component: (await import('@/features/member/TrainerPage')).default }) },
              { path: 'chat', element: <NotAvailable title="Chat" /> },
              { path: 'community', element: <NotAvailable title="Community" /> },
              { path: 'complaints', lazy: async () => ({ Component: (await import('@/features/member/complaints/ComplaintsPage')).default }) },
              { path: 'complaints/new', lazy: async () => ({ Component: (await import('@/features/member/complaints/NewComplaintPage')).default }) },
              { path: 'complaints/:id', lazy: async () => ({ Component: (await import('@/features/member/complaints/ComplaintDetailPage')).default }) },
              { path: 'profile', lazy: async () => ({ Component: (await import('@/features/member/ProfilePage')).default }) },
            ],
          },
        ],
      },
      {
        element: <RequireRole role="TRAINER" />,
        children: [
          {
            path: '/trainer',
            lazy: async () => ({ Component: (await import('@/features/trainer/TrainerLayout')).default }),
            children: [
              { index: true, element: <Navigate to="home" replace /> },
              { path: 'home', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerHome }) },
              { path: 'clients', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerClients }) },
              { path: 'workouts', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerWorkouts }) },
              { path: 'workouts/new', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).NewWorkout }) },
              { path: 'schedule', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerSchedule }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerMore }) },
              { path: '*', element: <Navigate to="/trainer/home" replace /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole role="RECEPTIONIST" />,
        children: [
          {
            path: '/reception',
            lazy: async () => ({ Component: (await import('@/features/reception/ReceptionLayout')).default }),
            children: [
              { index: true, element: <Navigate to="desk" replace /> },
              { path: 'desk', lazy: async () => ({ Component: (await import('@/features/reception/ReceptionPages')).DeskPage }) },
              { path: 'members', lazy: async () => ({ Component: (await import('@/features/reception/ReceptionPages')).ReceptionMembersPage }) },
              { path: 'members/:id', lazy: async () => ({ Component: (await import('@/features/reception/ReceptionPages')).ReceptionMemberPage }) },
              { path: 'registrations', lazy: async () => ({ Component: (await import('@/features/owner/RegistrationsPage')).default }) },
              { path: 'invitations', lazy: async () => ({ Component: (await import('@/features/owner/InvitationsPage')).default }) },
              { path: 'payments', lazy: async () => ({ Component: (await import('@/features/reception/ReceptionPages')).ReceptionPaymentsPage }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/reception/ReceptionPages')).ReceptionMorePage }) },
              { path: '*', element: <Navigate to="/reception/desk" replace /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole role="OWNER" />,
        children: [
          {
            path: '/owner',
            lazy: async () => ({ Component: (await import('@/features/owner/OwnerLayout')).default }),
            children: [
              { index: true, element: <Navigate to="dashboard" replace /> },
              { path: 'dashboard', lazy: async () => ({ Component: (await import('@/features/owner/DashboardPage')).default }) },
              { path: 'members', lazy: async () => ({ Component: (await import('@/features/owner/MembersPage')).default }) },
              { path: 'members/:id', lazy: async () => ({ Component: (await import('@/features/owner/MemberDetailPage')).default }) },
              { path: 'trainers', lazy: async () => ({ Component: (await import('@/features/owner/TrainersPage')).default }) },
              { path: 'payments', lazy: async () => ({ Component: (await import('@/features/owner/PaymentsPage')).default }) },
              { path: 'complaints', lazy: async () => ({ Component: (await import('@/features/owner/ComplaintsPage')).default }) },
              { path: 'complaints/:id', lazy: async () => ({ Component: (await import('@/features/owner/ComplaintDetailPage')).default }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/owner/MorePage')).default }) },
              { path: 'attendance', lazy: async () => ({ Component: (await import('@/features/owner/AttendancePage')).default }) },
              { path: 'team', lazy: async () => ({ Component: (await import('@/features/owner/SmallPages')).TeamPage }) },
              { path: 'registrations', lazy: async () => ({ Component: (await import('@/features/owner/RegistrationsPage')).default }) },
              { path: 'invitations', lazy: async () => ({ Component: (await import('@/features/owner/InvitationsPage')).default }) },
              { path: 'equipment', lazy: async () => ({ Component: (await import('@/features/owner/EquipmentPage')).default }) },
              { path: 'plans', lazy: async () => ({ Component: (await import('@/features/owner/SmallPages')).PlansPage }) },
              { path: 'plans/new', lazy: async () => ({ Component: (await import('@/features/owner/PlanEditPage')).default }) },
              { path: 'plans/:id', lazy: async () => ({ Component: (await import('@/features/owner/PlanEditPage')).default }) },
              { path: 'equipment/new', lazy: async () => ({ Component: (await import('@/features/owner/EquipmentEditPage')).default }) },
              { path: 'equipment/:id', lazy: async () => ({ Component: (await import('@/features/owner/EquipmentDetailPage')).default }) },
              { path: 'equipment/:id/edit', lazy: async () => ({ Component: (await import('@/features/owner/EquipmentEditPage')).default }) },
              { path: 'public-profile', lazy: async () => ({ Component: (await import('@/features/owner/PublicProfilePage')).default }) },
              { path: 'settings', lazy: async () => ({ Component: (await import('@/features/owner/SmallPages')).SettingsPage }) },
              { path: 'account', lazy: async () => ({ Component: (await import('@/features/owner/SmallPages')).AccountPage }) },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
