import type { ComponentType } from 'react'

// The pages of the four bottom bars, by address: a swipe draws the neighbour beside the page on screen (GestureShell), outside
// the router. The same modules as router.tsx, so the code is the same chunk. A new bar page goes here too.
const load: Record<string, () => Promise<ComponentType>> = {
  '/member/dashboard': async () => (await import('@/features/member/DashboardPage')).default,
  '/member/workouts': async () => (await import('@/features/member/WorkoutsPage')).default,
  '/member/progress': async () => (await import('@/features/progress/ProgressView')).default,
  '/member/attendance': async () => (await import('@/features/member/AttendancePage')).default,
  '/member/membership': async () => (await import('@/features/member/MembershipPage')).default,
  '/member/more': async () => (await import('@/features/member/MorePage')).default,
  '/trainer/home': async () => (await import('@/features/trainer/TrainerPages')).TrainerHome,
  '/trainer/clients': async () => (await import('@/features/trainer/TrainerPages')).TrainerClients,
  '/trainer/workouts': async () => (await import('@/features/trainer/TrainerPages')).TrainerWorkouts,
  '/trainer/schedule': async () => (await import('@/features/trainer/TrainerPages')).TrainerSchedule,
  '/trainer/community': async () => (await import('@/features/community/CommunityFeed')).TrainerCommunityPage,
  '/trainer/more': async () => (await import('@/features/trainer/TrainerPages')).TrainerMore,
  '/reception/desk': async () => (await import('@/features/reception/ReceptionPages')).DeskPage,
  '/reception/members': async () => (await import('@/features/reception/ReceptionPages')).ReceptionMembersPage,
  '/reception/registrations': async () => (await import('@/features/owner/RegistrationsPage')).default,
  '/reception/payments': async () => (await import('@/features/reception/ReceptionPages')).ReceptionPaymentsPage,
  '/reception/more': async () => (await import('@/features/reception/ReceptionPages')).ReceptionMorePage,
  '/owner/dashboard': async () => (await import('@/features/owner/DashboardPage')).default,
  '/owner/members': async () => (await import('@/features/owner/MembersPage')).default,
  '/owner/payments': async () => (await import('@/features/owner/PaymentsPage')).default,
  '/owner/more': async () => (await import('@/features/owner/MorePage')).default,
}

const ready = new Map<string, ComponentType>()
/** The page if its code has arrived. */
export const readyPage = (path: string) => ready.get(path)
export const loadPage = async (path: string) => {
  const page = await load[path]?.()
  if (page) ready.set(path, page)
  return page
}
