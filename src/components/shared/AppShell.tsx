import type { CSSProperties, ReactNode } from 'react'
import { Bell } from '@phosphor-icons/react'
import { Outlet } from 'react-router'
import { useAuth } from '@/features/auth/AuthProvider'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useNotifications } from '@/features/member/api'
import { BackButton } from './BackButton'
import { BottomTabs, type Tab } from './BottomTabs'
import { GestureShell } from './GestureShell'
import { MarkrBrand } from './MarkrBrand'
import { NotificationBell } from './NotificationBell'
import { SectionTabs, type Section } from './SectionTabs'
import { SideNav, type NavItem } from './SideNav'

// The frame every role lives in (member, trainer, front desk, owner): left rail on a PC, bottom tabs on a phone, the markr.
// mark, a back button, the page, the notification bell. A role passes its tabs and links; the frame is written once.

const BELL = 'max-lg:[&>h1:first-child]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] max-lg:[&>nav:first-child]:pr-[var(--bell-room,3.5rem)]'

export function AppShell({ label, notificationsTo, tabs, rail, more, sections, narrow = false, bell = true, pageStyle, pageClassName = '', children }: {
  /** Names the bottom bar for screen readers ("Owner"). */
  label: string
  notificationsTo: string
  tabs: Tab[]
  /** Rail links, without Notifications (added here, with its unread dot). */
  rail: NavItem[]
  more: NavItem[]
  sections?: Section[]
  /** Phones-and-tablets column: member screens are narrower than the staff ones. */
  narrow?: boolean
  /** False on a page that puts its own buttons where the bell sits. */
  bell?: boolean
  pageStyle?: CSSProperties
  pageClassName?: string
  /** Extras that float over the page (assistant buttons, guides). */
  children?: ReactNode
}) {
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0
  const logo = gymLogoUrl(gym)
  const width = narrow ? 'max-w-md' : 'max-w-3xl'
  return (
    <GestureShell>
      <SideNav
        brand={gym?.gym_name ?? 'Gym'}
        logoUrl={logo}
        items={[...rail, { to: notificationsTo, label: 'Notifications', Icon: Bell, badge: unread > 0 }]}
        more={more}
        onSignOut={signOut}
      />
      <div className="lg:pl-[var(--rail-room)]">
        <MarkrBrand className={`${width} lg:max-w-none`} gymLogo={logo} gymName={gym?.gym_name} />
        <div style={pageStyle} className={`${pageClassName} relative mx-auto min-h-dvh ${width} px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 ${bell ? BELL : ''} lg:max-w-none lg:px-8 lg:pb-16 lg:pt-12`}>
          <BackButton tabs={tabs} />
          {sections && <SectionTabs sections={sections} />}
          <Outlet />
          {bell && <NotificationBell to={notificationsTo} unread={unread} />}
        </div>
      </div>
      <BottomTabs tabs={tabs} label={label} className={narrow ? 'max-w-md' : undefined} />
      {children}
    </GestureShell>
  )
}
