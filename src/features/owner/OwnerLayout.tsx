import { DownloadSimple, CalendarX, ChatTeardropText, ClockCounterClockwise, ChartBar, ChatCircleText, ChatText, ClockCountdown, CurrencyInr, DotsThreeCircle, Fingerprint, Gear, House, Lock, Megaphone, PersonSimpleRun, QrCode, Ranking, Receipt, Sparkle, Storefront, Ticket, UsersThree, Wallet, Wrench } from '@phosphor-icons/react'
import { useLayoutEffect } from 'react'
import { AppShell } from '@/components/shared/AppShell'
import { type Tab } from '@/components/shared/BottomTabs'
import { type NavItem } from '@/components/shared/SideNav'
import { type Section } from '@/components/shared/SectionTabs'
import { MarkrChat, openMarkr } from './MarkrChat'
import { GuideOverlay } from '@/features/member/guide/GuideOverlay'
import { useWaiting } from '@/features/staff/useWaiting'
import { StaffWindows } from '@/features/staff/StaffWindows'

// Phones: four tabs; everything else is under More, in the same groups the PC rail menu uses.
const tabs: Tab[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Billing', Icon: CurrencyInr },
  { to: '/owner/more', label: 'More', Icon: DotsThreeCircle },
]

// PC: the seven places opened most sit in the left rail, the rest behind "More". One entry per place: pages that are parts of one job
// (Payments and Dues, Team and Trainers, ...) share a place and link each other with SectionTabs.
const railItems: NavItem[] = [
  ...tabs.slice(0, 2),
  { to: '/owner/team', label: 'Staff', Icon: PersonSimpleRun },
  tabs[2],
  { to: '/owner/registrations', label: 'Registrations', Icon: QrCode },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
]
// Same groups, order and colours as the More page (People, Money, Members, Gym); notifications live on the bell, not here.
const railMore: NavItem[] = [
  { to: '/owner/team', label: 'Team and pay', Icon: PersonSimpleRun, tone: '--group-people', group: 'People' },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint, tone: '--group-people', group: 'People' },
  { to: '/owner/registrations', label: 'Registrations', Icon: QrCode, tone: '--group-people', group: 'People' },
  { to: '/owner/reports', label: 'Reports', Icon: ChartBar, tone: '--group-money', group: 'Money' },
  { to: '/owner/expenses', label: 'Expenses', Icon: Wallet, tone: '--group-money', group: 'Money' },
  { to: '/owner/bills', label: 'Bills', Icon: Receipt, tone: '--group-money', group: 'Money' },
  { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown, tone: '--group-money', group: 'Money' },
  { to: '/owner/plans', label: 'Plans', Icon: Ticket, tone: '--group-money', group: 'Money' },
  { to: '/owner/messages', label: 'Messages', Icon: ChatText, tone: '--group-members', group: 'Members' },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText, tone: '--group-members', group: 'Members' },
  { to: '/owner/community', label: 'Community', Icon: Megaphone, tone: '--group-members', group: 'Members' },
  { to: '/owner/leaderboard', label: 'Leaderboard', Icon: Ranking, tone: '--group-members', group: 'Members' },
  { to: '/owner/settings', label: 'Gym settings', Icon: Gear, tone: '--group-gym', group: 'Gym' },
  { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront, tone: '--group-gym', group: 'Gym' },
  { to: '/owner/closures', label: 'Holidays', Icon: CalendarX, tone: '--group-gym', group: 'Gym' },
  { to: '/owner/equipment', label: 'Equipment', Icon: Wrench, tone: '--group-gym', group: 'Gym' },
  { to: '/owner/downloads', label: 'Downloads', Icon: DownloadSimple, tone: '--group-gym', group: 'Gym' },
  { to: '/owner/account', label: 'Password', Icon: Lock, tone: '--group-gym', group: 'Gym' },
  { to: '/owner/change-log', label: 'Change log', Icon: ClockCounterClockwise, tone: '--group-gym', group: 'Gym' },
  { to: '/owner/more?feedback=1', label: 'Feedback', Icon: ChatTeardropText, tone: '--group-gym', group: 'Gym' },
]

/** Tabs join only pages that are views or stages of one thing. Setup pages (settings, profile, closed days,
 *  equipment, bill settings) stay separate pages; they are listed together on More because all are setup. */
export const OWNER_SECTIONS: Section[] = [
  { title: 'Team', items: [{ to: '/owner/team', label: 'Staff and pay' }, { to: '/owner/trainers', label: 'Trainers' }, { to: '/owner/receptionists', label: 'Receptionists' }] },
  { title: 'Attendance', items: [{ to: '/owner/attendance', label: 'Visits' }, { to: '/owner/devices', label: 'Fingerprint readers' }] },
  { title: 'Billing', items: [
    { to: '/owner/payments', label: 'Payments' }, { to: '/owner/bills', label: 'Bills' }, { to: '/owner/dues', label: 'Dues' }, { to: '/owner/expenses', label: 'Expenses', wideOnly: true }, { to: '/owner/reports', label: 'Reports', wideOnly: true },
  ] },
  { title: 'Plans', items: [{ to: '/owner/plans', label: 'Memberships' }, { to: '/owner/services', label: 'PT and services' }] },
  { title: 'Messages', items: [{ to: '/owner/messages', label: 'WhatsApp' }, { to: '/owner/chat-logs', label: 'Chat records' }] },
]

/** The other pages of the same place (its tabs), so a sub page keeps its menu selected. */
const alsoOf = (to: string) => OWNER_SECTIONS.find((s) => s.items.some((i) => i.to === to))?.items.map((i) => i.to).filter((t) => t !== to)
const withAlso = <T extends { to: string }>(list: T[]): T[] => list.map((i) => ({ ...i, also: alsoOf(i.to) }))
const RAIL = withAlso(railItems)
// A sibling with a line of its own (Bills beside Dues) lights only its own line.
const listed = new Set([...railItems, ...railMore].map((i) => i.to))
const MORE = railMore.filter((m) => !railItems.some((r) => r.to === m.to)).map((i) => ({ ...i, also: alsoOf(i.to)?.filter((t) => !listed.has(t)) }))
// On phones every page that is not one of the three tabs lives under More, so More stays selected on all of them.
// Groups is reached from the Members page menu, so it keeps Members selected.
const TABS = tabs.map((t, i) => i < tabs.length - 1 ? { ...t, also: t.to === '/owner/members' ? ['/owner/groups'] : alsoOf(t.to) }
  : { ...t, also: railMore.flatMap((i) => [i.to, ...(alsoOf(i.to) ?? [])]) })

export default function OwnerLayout() {
  const waiting = useWaiting()
  // The owner's PC screens keep their hover effects (styles/owner-hover.css); the mark goes when the layout does.
  useLayoutEffect(() => {
    document.documentElement.dataset.ownerHover = ''
    return () => { delete document.documentElement.dataset.ownerHover }
  }, [])
  // What waits for the owner, by place; on a phone More carries the sum of the places inside it.
  const counts: Record<string, number | undefined> = {
    '/owner/payments': waiting?.payments,
    '/owner/registrations': waiting?.registrations,
    '/owner/complaints': waiting?.complaints,
    '/owner/more': (waiting?.registrations ?? 0) + (waiting?.complaints ?? 0),
  }
  const counted = <T extends { to: string }>(list: T[]) => list.map((i) => ({ ...i, count: counts[i.to] }))
  return (
    <AppShell
      label="Owner"
      notificationsTo="/owner/notifications"
      accountTo="/owner/account"
      tabs={counted(TABS)}
      rail={counted(RAIL)}
      more={MORE}
      sections={OWNER_SECTIONS.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, count: i.to === '/owner/payments' ? waiting?.payments : undefined })) }))}
      railAction={{ label: 'Ask markr.', name: 'Open markr. Intelligence', Icon: Sparkle, onClick: openMarkr }}
    >
      <MarkrChat />
      <StaffWindows owner />
      <GuideOverlay />
    </AppShell>
  )
}
