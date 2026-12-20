import { SectionTabs, type Section } from '@/components/shared/SectionTabs'
import { Bell, ChatText, ClipboardText, ClockCountdown, CurrencyInr, DotsThreeCircle, Fingerprint, House, Lock, Megaphone, Receipt, UsersThree } from '@phosphor-icons/react'
import { Outlet } from 'react-router'
import { BackButton } from '@/components/shared/BackButton'
import { BottomTabs, type Tab } from '@/components/shared/BottomTabs'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { MarkrBrand } from '@/components/shared/MarkrBrand'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { APP_ICON, gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useNotifications } from '../member/api'

// Phones: icon-only bottom bar. PC: the left rail. Each icon keeps an aria-label.
const tabs: Tab[] = [
  { to: '/reception/desk', label: 'Desk', Icon: House },
  { to: '/reception/members', label: 'Members', Icon: UsersThree },
  { to: '/reception/registrations', label: 'Sign-ups', Icon: ClipboardText },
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
  { title: 'Sign-ups', items: [{ to: '/reception/invitations', label: 'Invite' }, { to: '/reception/registrations', label: 'To review' }] },
  { title: 'Billing', items: [
    { to: '/reception/payments', label: 'Payments' }, { to: '/reception/bills', label: 'Bills' }, { to: '/reception/dues', label: 'Dues' },
  ] },
]

export default function ReceptionLayout() {
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} logoUrl={gymLogoUrl(gym) ?? APP_ICON} items={[...railItems, { to: '/reception/notifications', label: 'Notifications', Icon: Bell, badge: unread > 0 }]} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[var(--rail-room)]">
        <MarkrBrand className="max-w-3xl lg:max-w-none" />
        <div className="relative mx-auto min-h-dvh max-w-3xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 max-lg:[&>h1:first-child]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] lg:max-w-none lg:px-8 lg:pb-16 lg:pt-12">
          <BackButton tabs={tabs} />
          <SectionTabs sections={RECEPTION_SECTIONS} />
          <Outlet />
          <NotificationBell to="/reception/notifications" unread={unread} />
        </div>
      </div>
      <BottomTabs tabs={tabs} label="Reception" />
    </GestureShell>
  )
}
