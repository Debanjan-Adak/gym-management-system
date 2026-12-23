import { AppShell } from '@/components/shared/AppShell'
import { type Section } from '@/components/shared/SectionTabs'
import { ChatText, ClipboardText, ClockCountdown, CurrencyInr, DotsThreeCircle, Fingerprint, HourglassMedium, House, Lock, Megaphone, Money, Ranking, Receipt, UsersThree } from '@phosphor-icons/react'
import { type Tab } from '@/components/shared/BottomTabs'
import { StaffWindows } from '@/features/staff/StaffWindows'
import { useWaiting } from '@/features/staff/useWaiting'
import { type NavItem } from '@/components/shared/SideNav'

// Phones: icon-only bottom bar. PC: the left rail. Each icon keeps an aria-label.
const tabs: Tab[] = [
  { to: '/reception/desk', label: 'Desk', Icon: House },
  { to: '/reception/members', label: 'Members', Icon: UsersThree },
  { to: '/reception/registrations', label: 'Registrations', Icon: ClipboardText },
  { to: '/reception/fingerprints', label: 'Fingerprints', Icon: Fingerprint },
  { to: '/reception/more', label: 'More', Icon: DotsThreeCircle },
]
const railItems: NavItem[] = [
  ...tabs.slice(0, 4),
  { to: '/reception/payments', label: 'Payments', Icon: CurrencyInr },
  { to: '/reception/bills', label: 'Bills', Icon: Receipt },
  { to: '/reception/dues', label: 'Dues', Icon: ClockCountdown },
  { to: '/reception/ending', label: 'Plans ending', Icon: HourglassMedium },
]
const railMore: NavItem[] = [
  { to: '/reception/messages', label: 'Send messages', Icon: ChatText, tone: '--group-members', group: 'Messages' },
  { to: '/reception/community', label: 'Community', Icon: Megaphone, tone: '--group-members', group: 'Messages' },
  { to: '/reception/leaderboard', label: 'Leaderboard', Icon: Ranking, tone: '--group-members', group: 'Messages' },
  { to: '/reception/pay', label: 'My pay slip', Icon: Money, tone: '--group-people', group: 'You' },
  { to: '/reception/more', label: 'Account', Icon: Lock, tone: '--group-people', group: 'You' },
]

// Pages that are parts of one job link each other with tabs (see OWNER_SECTIONS).
const RECEPTION_SECTIONS: Section[] = [
  { title: 'Billing', items: [
    { to: '/reception/payments', label: 'Payments' }, { to: '/reception/bills', label: 'Bills' }, { to: '/reception/dues', label: 'Dues' }, { to: '/reception/ending', label: 'Plans ending' },
  ] },
]

export default function ReceptionLayout() {
  const waiting = useWaiting()
  const counts: Record<string, number | undefined> = { '/reception/registrations': waiting?.registrations, '/reception/payments': waiting?.payments }
  const counted = <T extends { to: string }>(list: T[]) => list.map((i) => ({ ...i, count: counts[i.to] }))
  return <AppShell label="Reception" notificationsTo="/reception/notifications" accountTo="/reception/more" tabs={counted(tabs)} rail={counted(railItems)} more={railMore} sections={RECEPTION_SECTIONS}><StaffWindows /></AppShell>
}
