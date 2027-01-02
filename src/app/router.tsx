import { useEffect } from 'react'
import { createBrowserRouter, matchRoutes, Navigate, Outlet, useLocation, type RouteObject } from 'react-router'
import { installBackStack } from '@/lib/backStack'
import { followTrailOnBack } from '@/components/shared/navTrail'
import { NotFoundPage, RouteError } from '@/components/shared/ErrorPages'
import { Splash } from '@/components/shared/Splash'
import { OfflineBar } from '@/components/shared/OfflineBar'
import { ToastHost } from '@/components/shared/ToastHost'
import { PushBridge } from '@/features/push/PushBridge'
import { PublicHome, RedirectIfSignedIn, RequireRole } from '@/features/auth/guards'
import { titleFor } from './page-titles'

const Root = () => {
  const { pathname } = useLocation()
  useEffect(() => { document.title = titleFor(pathname) }, [pathname])
  return (
    <>
      <OfflineBar />
      <ToastHost />
      <PushBridge />
      <Outlet />
    </>
  )
}

// Each role area is lazy-loaded so a member never downloads owner code.
installBackStack() // first: it hears popstate before the trail and the router
followTrailOnBack()
export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <Splash />,
    children: [
      {
        element: <PublicHome />,
        children: [{
          lazy: async () => ({ Component: (await import('@/features/public/PublicLayout')).default }),
          children: [{ path: '/', lazy: async () => ({ Component: (await import('@/features/public/HomePage')).default }) }],
        }],
      },
      {
        lazy: async () => ({ Component: (await import('@/features/public/PublicLayout')).default }),
        children: [
          { path: '/plans', lazy: async () => ({ Component: (await import('@/features/public/PlansPage')).default }) },
          { path: '/trainers', lazy: async () => ({ Component: (await import('@/features/public/TrainersPage')).default }) },
          { path: '/equipment', lazy: async () => ({ Component: (await import('@/features/public/EquipmentPage')).default }) },
          { path: '/offers', lazy: async () => ({ Component: (await import('@/features/public/OffersPage')).default }) },
          { path: '/privacy', lazy: async () => ({ Component: (await import('@/features/public/PrivacyPage')).default }) },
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
              { path: 'records', lazy: async () => ({ Component: (await import('@/features/member/PersonalRecordsPage')).default }) },
              { path: 'leaderboard', lazy: async () => ({ Component: (await import('@/features/member/LeaderboardPage')).default }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/member/MorePage')).default }) },
              { path: 'privacy', lazy: async () => ({ Component: (await import('@/features/public/PrivacyPage')).default }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'attendance', lazy: async () => ({ Component: (await import('@/features/member/AttendancePage')).default }) },
              { path: 'trainer', lazy: async () => ({ Component: (await import('@/features/member/TrainerPage')).default }) },
              { path: 'progress', lazy: async () => ({ Component: (await import('@/features/progress/ProgressView')).default }) },
              { path: 'nutrition', lazy: async () => ({ Component: (await import('@/features/nutrition/NutritionPage')).default }) },
              { path: 'chat', lazy: async () => ({ Component: (await import('@/features/chat/ChatList')).MemberChatList }) },
              { path: 'chat/:id', lazy: async () => ({ Component: (await import('@/features/chat/ChatThread')).MemberChatThread }) },
              { path: 'community', lazy: async () => ({ Component: (await import('@/features/community/CommunityFeed')).MemberCommunityPage }) },
              { path: 'complaints', lazy: async () => ({ Component: (await import('@/features/member/complaints/ComplaintsPage')).default }) },
              { path: 'complaints/:id', lazy: async () => ({ Component: (await import('@/features/member/complaints/ComplaintDetailPage')).default }) },
              { path: 'profile', lazy: async () => ({ Component: (await import('@/features/member/ProfilePage')).default }) },
              { path: 'card', element: <Navigate to="/member/profile" replace /> },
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
              { path: 'messages', lazy: async () => ({ Component: (await import('@/features/staff/comms/MessagesPage')).default }) },
              { path: 'clients/:memberId', lazy: async () => ({ Component: (await import('@/features/trainer/ClientDetailPage')).default }) },
              { path: 'workouts', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerWorkouts }) },
              { path: 'schedule', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerSchedule }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'chat', lazy: async () => ({ Component: (await import('@/features/chat/ChatList')).TrainerChatList }) },
              { path: 'chat/:id', lazy: async () => ({ Component: (await import('@/features/chat/ChatThread')).TrainerChatThread }) },
              { path: 'community', lazy: async () => ({ Component: (await import('@/features/community/CommunityFeed')).TrainerCommunityPage }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/trainer/TrainerPages')).TrainerMore }) },
              { path: 'privacy', lazy: async () => ({ Component: (await import('@/features/public/PrivacyPage')).default }) },
              { path: 'leaderboard', lazy: async () => ({ Component: (await import('@/features/member/LeaderboardPage')).default }) },
              { path: 'invitations', lazy: async () => ({ Component: (await import('@/features/owner/InvitationsPage')).default }) },
              { path: 'pay', lazy: async () => ({ Component: (await import('@/features/staff/PaySlipPage')).default }) },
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
              { path: 'pay', lazy: async () => ({ Component: (await import('@/features/staff/PaySlipPage')).default }) },
              { path: 'invoices/:id/print', lazy: async () => ({ Component: (await import('@/features/staff/InvoicePrintPage')).default }) },
              { path: 'registrations', lazy: async () => ({ Component: (await import('@/features/owner/RegistrationsPage')).default }), children: [{ path: ':id', lazy: async () => ({ Component: (await import('@/features/owner/RegistrationDetailPage')).default }) }] },
              { path: 'invitations', lazy: async () => ({ Component: (await import('@/features/owner/InvitationsPage')).default }) },
              { path: 'fingerprints', lazy: async () => ({ Component: (await import('@/features/owner/DevicesPage')).default }) },
              { path: 'dues', lazy: async () => ({ Component: (await import('@/features/owner/reports/DuesReport')).default }) },
              { path: 'bills', lazy: async () => ({ Component: (await import('@/features/staff/BillsPage')).default }) },
              { path: 'payments', lazy: async () => ({ Component: (await import('@/features/reception/ReceptionPages')).ReceptionPaymentsPage }) },
              { path: 'messages', lazy: async () => ({ Component: (await import('@/features/staff/comms/MessagesPage')).default }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'community', lazy: async () => ({ Component: (await import('@/features/community/CommunityFeed')).StaffCommunityPage }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/reception/ReceptionPages')).ReceptionMorePage }) },
              { path: 'privacy', lazy: async () => ({ Component: (await import('@/features/public/PrivacyPage')).default }) },
              { path: 'leaderboard', lazy: async () => ({ Component: (await import('@/features/member/LeaderboardPage')).default }) },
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
              // The old "members by state" page is now a tab of Members; dashboard links and bookmarks keep working.
              { path: 'members/list', lazy: async () => ({ Component: (await import('@/features/owner/MembersPage')).MembersListRedirect }) },
              { path: 'members/deleted', lazy: async () => ({ Component: (await import('@/features/owner/DeletedMembersPage')).default }) },
              { path: 'groups', lazy: async () => ({ Component: (await import('@/features/owner/GroupsPage')).default }) },
              { path: 'messages', lazy: async () => ({ Component: (await import('@/features/staff/comms/MessagesPage')).default }) },
              { path: 'closures', lazy: async () => ({ Component: (await import('@/features/owner/ClosuresPage')).default }) },
              { path: 'members/:id', lazy: async () => ({ Component: (await import('@/features/owner/MemberDetailPage')).default }) },
              { path: 'trainers', lazy: async () => ({ Component: (await import('@/features/owner/TrainersPage')).default }) },
              { path: 'payments', lazy: async () => ({ Component: (await import('@/features/owner/PaymentsPage')).default }) },
              { path: 'expenses', lazy: async () => ({ Component: (await import('@/features/owner/ExpensesPage')).default }) },
              { path: 'reports', lazy: async () => ({ Component: (await import('@/features/owner/reports/ReportsPage')).default }) },
              { path: 'complaints', lazy: async () => ({ Component: (await import('@/features/owner/ComplaintsPage')).default }), children: [{ path: ':id', lazy: async () => ({ Component: (await import('@/features/owner/ComplaintDetailPage')).default }) }] },
              { path: 'leaderboard', lazy: async () => ({ Component: (await import('@/features/member/LeaderboardPage')).default }) },
              { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/member/NotificationsPage')).default }) },
              { path: 'community', lazy: async () => ({ Component: (await import('@/features/community/CommunityFeed')).StaffCommunityPage }) },
              { path: 'downloads', lazy: async () => ({ Component: (await import('@/features/owner/DownloadsPage')).default }) },
              { path: 'chat-logs', lazy: async () => ({ Component: (await import('@/features/chat/ChatLogsExport')).default }) },
              { path: 'more', lazy: async () => ({ Component: (await import('@/features/owner/MorePage')).default }) },
              { path: 'privacy', lazy: async () => ({ Component: (await import('@/features/public/PrivacyPage')).default }) },
              { path: 'change-log', lazy: async () => ({ Component: (await import('@/features/owner/ChangeLogPage')).default }) },
              { path: 'attendance', lazy: async () => ({ Component: (await import('@/features/owner/AttendancePage')).default }) },
              { path: 'devices', lazy: async () => ({ Component: (await import('@/features/owner/DevicesPage')).default }) },
              { path: 'team', lazy: async () => ({ Component: (await import('@/features/owner/StaffPage')).TeamPage }) },
              { path: 'receptionists', lazy: async () => ({ Component: (await import('@/features/owner/StaffPage')).ReceptionistsPage }) },
              { path: 'team/:id', lazy: async () => ({ Component: (await import('@/features/owner/StaffPage')).StaffDetailPage }) },
              { path: 'registrations', lazy: async () => ({ Component: (await import('@/features/owner/RegistrationsPage')).default }), children: [{ path: ':id', lazy: async () => ({ Component: (await import('@/features/owner/RegistrationDetailPage')).default }) }] },
              { path: 'invitations', lazy: async () => ({ Component: (await import('@/features/owner/InvitationsPage')).default }) },
              { path: 'equipment', lazy: async () => ({ Component: (await import('@/features/owner/EquipmentPage')).default }), children: [{ path: ':id', lazy: async () => ({ Component: (await import('@/features/owner/EquipmentWindow')).default }) }] },
              { path: 'plans', lazy: async () => ({ Component: (await import('@/features/owner/SmallPages')).PlansPage }), children: [{ path: ':id', lazy: async () => ({ Component: (await import('@/features/owner/PlanEditPage')).default }) }] },
              { path: 'public-profile', lazy: async () => ({ Component: (await import('@/features/owner/PublicProfilePage')).default }) },
              { path: 'settings', lazy: async () => ({ Component: (await import('@/features/owner/SmallPages')).SettingsPage }) },
              { path: 'account', lazy: async () => ({ Component: (await import('@/features/owner/SmallPages')).AccountPage }) },
              { path: 'services', lazy: async () => ({ Component: (await import('@/features/owner/billing/ServicePlansPage')).default }), children: [{ path: ':id', lazy: async () => ({ Component: (await import('@/features/owner/billing/ServicePlanEditPage')).default }) }] },
              { path: 'invoices/:id/print', lazy: async () => ({ Component: (await import('@/features/staff/InvoicePrintPage')).default }) },
              { path: 'dues', lazy: async () => ({ Component: (await import('@/features/owner/reports/DuesReport')).default }) },
              { path: 'bills', lazy: async () => ({ Component: (await import('@/features/staff/BillsPage')).default }) },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

/** A link pointed at, focused or pressed fetches its page's code ahead of the tap (the code only, no data). */
function warm(e: Event) {
  const to = (e.target as Element | null)?.closest?.('a[href^="/"]')?.getAttribute('href')
  if (!to) return
  for (const { route } of matchRoutes(router.routes as RouteObject[], to.split('?')[0]) ?? []) if (typeof route.lazy === 'function') void route.lazy().catch(() => {})
}
if (typeof document !== 'undefined') for (const type of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(type, warm, { passive: true })
