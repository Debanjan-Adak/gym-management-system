import { CalendarX, ChartBar, ChatCircleText, ChatText, ClockCountdown, CurrencyInr, DotsThreeCircle, Fingerprint, Gear, House, Lock, Megaphone, PersonSimpleRun, QrCode, Receipt, Storefront, Ticket, UsersThree, Wrench } from '@phosphor-icons/react'
import { useLocation } from 'react-router'
import { AppShell } from '@/components/shared/AppShell'
import { type Tab } from '@/components/shared/BottomTabs'
import { type NavItem } from '@/components/shared/SideNav'
import { type Section } from '@/components/shared/SectionTabs'
import { MarkrChat } from './MarkrChat'
import { GuideOverlay } from '@/features/member/guide/GuideOverlay'
import { pageSummary } from './pageSummary'

// Phones: four tabs; everything else is under More, in the same groups the PC rail menu uses.
const tabs: Tab[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Billing', Icon: CurrencyInr },
  { to: '/owner/more', label: 'More', Icon: DotsThreeCircle },
]

// PC: the same three areas in a left rail, the rest behind "More". One entry per place: pages that are parts of one job
// (Invite and To review, Payments and Dues, ...) share a place and link each other with SectionTabs.
const railItems: NavItem[] = tabs.slice(0, 3)
// Same groups and order as the phone More page (People, Billing, Talk, Gym); notifications live on the bell, not here.
// Complaints sits in Talk: it is a conversation with members, next to Messages and Community.
const railMore: NavItem[] = [
  { to: '/owner/invitations', label: 'Sign-ups', Icon: QrCode, tone: '--group-people' },
  { to: '/owner/team', label: 'Team and pay', Icon: PersonSimpleRun, tone: '--group-people' },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint, tone: '--group-people' },
  { to: '/owner/bills', label: 'Bills', Icon: Receipt, tone: '--group-money' },
  { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown, tone: '--group-money' },
  { to: '/owner/reports', label: 'Reports', Icon: ChartBar, tone: '--group-money' },
  { to: '/owner/plans', label: 'Plans', Icon: Ticket, tone: '--group-money' },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText, tone: '--group-messages' },
  { to: '/owner/messages', label: 'Messages', Icon: ChatText, tone: '--group-messages' },
  { to: '/owner/community', label: 'Community', Icon: Megaphone, tone: '--group-messages' },
  { to: '/owner/settings', label: 'Gym settings', Icon: Gear, tone: '--group-gym' },
  { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront, tone: '--group-gym' },
  { to: '/owner/closures', label: 'Holidays and closed days', Icon: CalendarX, tone: '--group-gym' },
  { to: '/owner/equipment', label: 'Equipment', Icon: Wrench, tone: '--group-equipment' },
  { to: '/owner/account', label: 'Account and password', Icon: Lock, tone: '--group-gym' },
]

/** Tabs join only pages that are views or stages of one thing. Setup pages (settings, profile, closed days,
 *  equipment, bill settings) stay separate pages; they are listed together on More because all are setup. */
export const OWNER_SECTIONS: Section[] = [
  { title: 'Members', items: [
    { to: '/owner/members', label: 'Members' }, { to: '/owner/groups', label: 'Groups' }, { to: '/owner/members/deleted', label: 'Deleted' },
  ] },
  { title: 'Sign-ups', items: [{ to: '/owner/invitations', label: 'Invite' }, { to: '/owner/registrations', label: 'To review' }] },
  { title: 'Team', items: [{ to: '/owner/team', label: 'Staff and pay' }, { to: '/owner/trainers', label: 'Trainers' }, { to: '/owner/receptionists', label: 'Receptionists' }] },
  { title: 'Attendance', items: [{ to: '/owner/attendance', label: 'Visits' }, { to: '/owner/devices', label: 'Fingerprint readers' }] },
  { title: 'Billing', items: [
    { to: '/owner/payments', label: 'Payments' }, { to: '/owner/bills', label: 'Bills' }, { to: '/owner/dues', label: 'Dues' }, { to: '/owner/reports', label: 'Reports' },
  ] },
  { title: 'Plans', items: [{ to: '/owner/plans', label: 'Memberships' }, { to: '/owner/services', label: 'PT and services' }] },
  { title: 'Messages', items: [{ to: '/owner/messages', label: 'WhatsApp' }, { to: '/owner/chat-logs', label: 'Chat records' }] },
]

/** The other pages of the same place (its tabs), so a sub page keeps its menu selected. */
const alsoOf = (to: string) => OWNER_SECTIONS.find((s) => s.items.some((i) => i.to === to))?.items.map((i) => i.to).filter((t) => t !== to)
const withAlso = <T extends { to: string }>(list: T[]): T[] => list.map((i) => ({ ...i, also: alsoOf(i.to) }))
const RAIL = withAlso(railItems)
const MORE = withAlso(railMore)
// On phones every page that is not one of the three tabs lives under More, so More stays selected on all of them.
const TABS = tabs.map((t, i) => i < tabs.length - 1 ? { ...t, also: alsoOf(t.to) }
  : { ...t, also: railMore.flatMap((i) => [i.to, ...(alsoOf(i.to) ?? [])]) })

export default function OwnerLayout() {
  // Members has its own two header buttons (+ and ...), so the bell steps aside there and frees the title row.
  const { pathname } = useLocation()
  return (
    <AppShell
      label="Owner"
      notificationsTo="/owner/notifications"
      tabs={TABS}
      rail={RAIL}
      more={MORE}
      sections={OWNER_SECTIONS}
      bell={pathname !== '/owner/members'}
      pageStyle={pageSummary(pathname)}
      pageClassName="page-summary"
    >
      <MarkrChat />
      <GuideOverlay />
    </AppShell>
  )
}
