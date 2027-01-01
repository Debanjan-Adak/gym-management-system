import { AppShell } from '@/components/shared/AppShell'
import { type Section } from '@/components/shared/SectionTabs'
import { ChatTeardropText, ChatText, ClipboardText, CurrencyInr, DotsThreeCircle, Fingerprint, House, Lock, Megaphone, Money, Ranking, UsersThree } from '@phosphor-icons/react'
import { type Tab } from '@/components/shared/BottomTabs'
import { StaffWindows } from '@/features/staff/StaffWindows'
import { usePendingPosts } from '@/features/community/community-api'
import { atRegistrations, useWaiting } from '@/features/staff/useWaiting'
import { type NavItem } from '@/components/shared/SideNav'

// Four places and More: icons at the bottom of a phone (each keeps an aria-label). Payments,
// Bills and Dues are one place with tabs, as for the owner; the readers are reached from Registrations.
const tabs: Tab[] = [
  { to: '/reception/desk', label: 'Desk', Icon: House },
  { to: '/reception/members', label: 'Members', Icon: UsersThree },
  { to: '/reception/registrations', label: 'Registrations', Icon: ClipboardText, also: ['/reception/fingerprints'] },
  { to: '/reception/payments', label: 'Billing', Icon: CurrencyInr, also: ['/reception/bills', '/reception/dues'] },
  { to: '/reception/more', label: 'More', Icon: DotsThreeCircle },
]
// A PC has room for seven. Picked from what reception did from 2 Nov to 1 Jan: fingerprints and bills most, then posts, then new members.
const rail: NavItem[] = [
  ...tabs.slice(0, 2),
  { to: '/reception/registrations', label: 'Registrations', Icon: ClipboardText },
  tabs[3],
  { to: '/reception/fingerprints', label: 'Fingerprints', Icon: Fingerprint },
  { to: '/reception/messages', label: 'Messages', Icon: ChatText },
  { to: '/reception/community', label: 'Community', Icon: Megaphone },
]
const railMore: NavItem[] = [
  { to: '/reception/leaderboard', label: 'Leaderboard', Icon: Ranking, tone: '--group-members', group: 'Gym' },
  { to: '/reception/more?feedback=1', label: 'Feedback', Icon: ChatTeardropText, tone: '--group-gym', group: 'Gym' },
  { to: '/reception/pay', label: 'My pay slip', Icon: Money, tone: '--group-people', group: 'You' },
  { to: '/reception/more', label: 'Account', Icon: Lock, tone: '--group-people', group: 'You' },
]

// Pages that are parts of one job link each other with tabs (see OWNER_SECTIONS).
const RECEPTION_SECTIONS: Section[] = [
  { title: 'Billing', items: [
    { to: '/reception/payments', label: 'Payments' }, { to: '/reception/bills', label: 'Bills' }, { to: '/reception/dues', label: 'Dues' },
  ] },
]

export default function ReceptionLayout() {
  const waiting = useWaiting()
  const posts = usePendingPosts(true).data?.length
  const counts: Record<string, number | undefined> = { '/reception/registrations': atRegistrations(waiting), '/reception/payments': waiting?.payments, '/reception/community': posts, '/reception/more': posts }
  const counted = <T extends { to: string }>(list: T[]) => list.map((i) => ({ ...i, count: counts[i.to] }))
  return <AppShell label="Reception" notificationsTo="/reception/notifications" accountTo="/reception/more" tabs={counted(tabs)} rail={counted(rail)} more={railMore} sections={RECEPTION_SECTIONS.map((s) => ({ ...s, items: counted(s.items) }))}><StaffWindows /></AppShell>
}
