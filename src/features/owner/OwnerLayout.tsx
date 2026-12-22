import { CalendarX, ChartBar, ChatCircleText, ChatText, ClockCountdown, CurrencyInr, DotsThreeCircle, Fingerprint, Gear, House, Lock, Megaphone, PersonSimpleRun, QrCode, Ranking, Receipt, Storefront, Ticket, UsersThree, Wallet, Wrench } from '@phosphor-icons/react'
import { useLocation } from 'react-router'
import { AppShell } from '@/components/shared/AppShell'
import { type Tab } from '@/components/shared/BottomTabs'
import { type NavItem } from '@/components/shared/SideNav'
import { type Section } from '@/components/shared/SectionTabs'
import { MarkrChat } from './MarkrChat'
import { GuideOverlay } from '@/features/member/guide/GuideOverlay'
import { useWaiting } from '@/features/staff/useWaiting'
import { pageSummary } from './pageSummary'

// Phones: four tabs; everything else is under More, in the same groups the PC rail menu uses.
const tabs: Tab[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Billing', Icon: CurrencyInr },
  { to: '/owner/more', label: 'More', Icon: DotsThreeCircle },
]

// PC: the seven places opened most sit in the left rail, the rest behind "More". One entry per place: pages that are parts of one job
// (Invite and To review, Payments and Dues, ...) share a place and link each other with SectionTabs.
const railItems: NavItem[] = [
  ...tabs.slice(0, 3),
  { to: '/owner/invitations', label: 'Registrations', Icon: QrCode },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
  { to: '/owner/plans', label: 'Plans', Icon: Ticket },
]
// Same groups, order and colours as the More page (People, Money, Members, Gym); notifications live on the bell, not here.
const railMore: NavItem[] = [
  { to: '/owner/team', label: 'Team and pay', Icon: PersonSimpleRun, tone: '--group-people' },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint, tone: '--group-people' },
  { to: '/owner/invitations', label: 'Registrations', Icon: QrCode, tone: '--group-people' },
  { to: '/owner/reports', label: 'Reports', Icon: ChartBar, tone: '--group-money' },
  { to: '/owner/expenses', label: 'Expenses', Icon: Wallet, tone: '--group-money' },
  { to: '/owner/bills', label: 'Bills', Icon: Receipt, tone: '--group-money' },
  { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown, tone: '--group-money' },
  { to: '/owner/plans', label: 'Plans', Icon: Ticket, tone: '--group-money' },
  { to: '/owner/messages', label: 'Messages', Icon: ChatText, tone: '--group-members' },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText, tone: '--group-members' },
  { to: '/owner/community', label: 'Community', Icon: Megaphone, tone: '--group-members' },
  { to: '/owner/leaderboard', label: 'Leaderboard', Icon: Ranking, tone: '--group-members' },
  { to: '/owner/settings', label: 'Gym settings', Icon: Gear, tone: '--group-gym' },
  { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront, tone: '--group-gym' },
  { to: '/owner/closures', label: 'Holidays and closed days', Icon: CalendarX, tone: '--group-gym' },
  { to: '/owner/equipment', label: 'Equipment', Icon: Wrench, tone: '--group-gym' },
  { to: '/owner/account', label: 'Account and password', Icon: Lock, tone: '--group-gym' },
]

/** Tabs join only pages that are views or stages of one thing. Setup pages (settings, profile, closed days,
 *  equipment, bill settings) stay separate pages; they are listed together on More because all are setup. */
export const OWNER_SECTIONS: Section[] = [
  { title: 'Members', items: [
    { to: '/owner/members', label: 'Members' }, { to: '/owner/groups', label: 'Groups' }, { to: '/owner/members/deleted', label: 'Deleted' },
  ] },
  { title: 'Registrations', items: [{ to: '/owner/invitations', label: 'Invite' }, { to: '/owner/registrations', label: 'To review' }] },
  { title: 'Team', items: [{ to: '/owner/team', label: 'Staff and pay' }, { to: '/owner/trainers', label: 'Trainers' }, { to: '/owner/receptionists', label: 'Receptionists' }] },
  { title: 'Attendance', items: [{ to: '/owner/attendance', label: 'Visits' }, { to: '/owner/devices', label: 'Fingerprint readers' }] },
  { title: 'Billing', items: [
    { to: '/owner/payments', label: 'Payments' }, { to: '/owner/expenses', label: 'Expenses' }, { to: '/owner/bills', label: 'Bills' }, { to: '/owner/dues', label: 'Dues' }, { to: '/owner/reports', label: 'Reports' },
  ] },
  { title: 'Plans', items: [{ to: '/owner/plans', label: 'Memberships' }, { to: '/owner/services', label: 'PT and services' }] },
  { title: 'Messages', items: [{ to: '/owner/messages', label: 'WhatsApp' }, { to: '/owner/chat-logs', label: 'Chat records' }] },
]

/** The other pages of the same place (its tabs), so a sub page keeps its menu selected. */
const alsoOf = (to: string) => OWNER_SECTIONS.find((s) => s.items.some((i) => i.to === to))?.items.map((i) => i.to).filter((t) => t !== to)
const withAlso = <T extends { to: string }>(list: T[]): T[] => list.map((i) => ({ ...i, also: alsoOf(i.to) }))
const RAIL = withAlso(railItems)
const MORE = withAlso(railMore.filter((m) => !railItems.some((r) => r.to === m.to)))
// On phones every page that is not one of the three tabs lives under More, so More stays selected on all of them.
const TABS = tabs.map((t, i) => i < tabs.length - 1 ? { ...t, also: alsoOf(t.to) }
  : { ...t, also: railMore.flatMap((i) => [i.to, ...(alsoOf(i.to) ?? [])]) })

export default function OwnerLayout() {
  const { pathname } = useLocation()
  const waiting = useWaiting()
  // What waits for the owner, by place; on a phone More carries the sum of the places inside it.
  const counts: Record<string, number | undefined> = {
    '/owner/payments': waiting?.payments,
    '/owner/invitations': waiting?.registrations,
    '/owner/complaints': waiting?.complaints,
    '/owner/more': (waiting?.registrations ?? 0) + (waiting?.complaints ?? 0),
  }
  const counted = <T extends { to: string }>(list: T[]) => list.map((i) => ({ ...i, count: counts[i.to] }))
  return (
    <AppShell
      label="Owner"
      notificationsTo="/owner/notifications"
      tabs={counted(TABS)}
      rail={counted(RAIL)}
      more={MORE}
      sections={OWNER_SECTIONS.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, count: i.to === '/owner/registrations' ? waiting?.registrations : i.to === '/owner/payments' ? waiting?.payments : undefined })) }))}
      pageStyle={pageSummary(pathname)}
      pageClassName="page-summary"
    >
      <MarkrChat />
      <GuideOverlay />
    </AppShell>
  )
}
