import { AppShell } from '@/components/shared/AppShell'
import { type Section } from '@/components/shared/SectionTabs'
import { ChatText, ClipboardText, ClockCountdown, CurrencyInr, DotsThreeCircle, Fingerprint, House, Lock, Megaphone, Receipt, UsersThree } from '@phosphor-icons/react'
import { type Tab } from '@/components/shared/BottomTabs'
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
]
const railMore: NavItem[] = [
  { to: '/reception/messages', label: 'Send messages', Icon: ChatText },
  { to: '/reception/community', label: 'Community', Icon: Megaphone },
  { to: '/reception/pay', label: 'My pay slip', Icon: Receipt },
  { to: '/reception/more', label: 'Account', Icon: Lock },
]

// Pages that are parts of one job link each other with tabs (see OWNER_SECTIONS).
const RECEPTION_SECTIONS: Section[] = [
  { title: 'Registrations', items: [{ to: '/reception/invitations', label: 'Invite' }, { to: '/reception/registrations', label: 'To review' }] },
  { title: 'Billing', items: [
    { to: '/reception/payments', label: 'Payments' }, { to: '/reception/bills', label: 'Bills' }, { to: '/reception/dues', label: 'Dues' },
  ] },
]

export default function ReceptionLayout() {
  const waiting = useWaiting()
  const counts: Record<string, number | undefined> = { '/reception/registrations': waiting?.registrations, '/reception/payments': waiting?.payments }
  const counted = <T extends { to: string }>(list: T[]) => list.map((i) => ({ ...i, count: counts[i.to] }))
  return <AppShell label="Reception" notificationsTo="/reception/notifications" tabs={counted(tabs)} rail={counted(railItems)} more={railMore} sections={RECEPTION_SECTIONS} />
}
