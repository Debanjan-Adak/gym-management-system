import {
  ChatCircleText, ChatText, CurrencyInr, DotsThreeCircle, Fingerprint, House, PersonSimpleRun, QrCode, Gear, Lock, Storefront, Ticket, UsersThree, Wrench,
} from '@phosphor-icons/react'
import { Outlet, useLocation } from 'react-router'
import { BackButton } from '@/components/shared/BackButton'
import { BottomTabs, type Tab } from '@/components/shared/BottomTabs'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { MarkrBrand } from '@/components/shared/MarkrBrand'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { SectionTabs, type Section } from '@/components/shared/SectionTabs'
import { useAuth } from '@/features/auth/AuthProvider'
import { APP_ICON, gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useNotifications } from '../member/api'
import { MarkrChat } from './MarkrChat'

// Phones: icon-only bottom bar. Each icon keeps an aria-label.
const tabs: Tab[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Payments', Icon: CurrencyInr },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/owner/more', label: 'More', Icon: DotsThreeCircle },
]

// PC: the main areas in a left rail, the rest behind "More". One entry per place: pages that are parts of one job
// (Invite and To review, Payments and Dues, ...) share a place and link each other with SectionTabs.
const railItems: NavItem[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Money', Icon: CurrencyInr },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
  { to: '/owner/invitations', label: 'Sign-ups', Icon: QrCode },
  { to: '/owner/plans', label: 'Plans', Icon: Ticket },
]
// Same order as the phone More page; notifications live on the bell, not here.
const railMore: NavItem[] = [
  { to: '/owner/team', label: 'Team and pay', Icon: PersonSimpleRun },
  { to: '/owner/messages', label: 'Messages', Icon: ChatText },
  { to: '/owner/equipment', label: 'Equipment and closed days', Icon: Wrench },
  { to: '/owner/settings', label: 'Gym settings', Icon: Gear },
  { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
  { to: '/owner/account', label: 'Account', Icon: Lock },
]

/** The places with more than one page, and their pages in tab order. */
export const OWNER_SECTIONS: Section[] = [
  { title: 'Members', items: [
    { to: '/owner/members', label: 'Members' }, { to: '/owner/groups', label: 'Groups' }, { to: '/owner/members/deleted', label: 'Deleted' },
  ] },
  { title: 'Sign-ups', items: [{ to: '/owner/invitations', label: 'Invite' }, { to: '/owner/registrations', label: 'To review' }] },
  { title: 'Attendance', items: [{ to: '/owner/attendance', label: 'Visits' }, { to: '/owner/devices', label: 'Fingerprint readers' }] },
  { title: 'Team', items: [{ to: '/owner/team', label: 'Staff and pay' }, { to: '/owner/trainers', label: 'Trainers' }] },
  { title: 'Plans', items: [{ to: '/owner/plans', label: 'Memberships' }, { to: '/owner/services', label: 'PT and services' }] },
  { title: 'Money', items: [
    { to: '/owner/payments', label: 'Payments' }, { to: '/owner/bills', label: 'Bills' }, { to: '/owner/dues', label: 'Dues' },
    { to: '/owner/reports', label: 'Reports' }, { to: '/owner/billing', label: 'Bill settings' },
  ] },
  { title: 'Messages', items: [
    { to: '/owner/messages', label: 'Send' }, { to: '/owner/templates', label: 'Templates' },
    { to: '/owner/community', label: 'Community' }, { to: '/owner/chat-logs', label: 'Chat records' },
  ] },
  { title: 'Equipment and closed days', items: [
    { to: '/owner/equipment', label: 'Equipment' }, { to: '/owner/closures', label: 'Closed days' }, { to: '/owner/foods', label: 'Food list' },
  ] },
]

export default function OwnerLayout() {
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0
  // Members has its own two header buttons (+ and ...), so the bell steps aside there and frees the title row.
  const bell = useLocation().pathname !== '/owner/members'

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} logoUrl={gymLogoUrl(gym) ?? APP_ICON} items={railItems} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[72px]">
        <MarkrBrand className="max-w-3xl lg:max-w-7xl" />
        <div className={`relative mx-auto min-h-dvh ${bell ? 'max-lg:[&>:first-child]:pr-14 max-lg:[&>*:has(>h1)]:pr-14' : ''} max-w-3xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 lg:max-w-7xl lg:px-12 lg:pb-16 lg:pt-10`}>
          <BackButton tabs={tabs} />
          <SectionTabs sections={OWNER_SECTIONS} />
          <Outlet />
          {bell && <NotificationBell to="/owner/notifications" unread={unread} />}
        </div>
      </div>
      <BottomTabs tabs={tabs} label="Owner" />
      <MarkrChat />
    </GestureShell>
  )
}
