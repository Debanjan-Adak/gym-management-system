import type { Icon } from '@phosphor-icons/react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { inPlace } from './SideNav'

export type Tab = { to: string; label: string; Icon: Icon; also?: string[] }

/** True when the app has its own page to go back to (never leave the app). */
const canGoBack = () => (window.history.state?.idx ?? 0) > 0

/** The phone/tablet tab bar: icons only, always filled; the selected tab is darker with a pill behind it.
 *  Each tab keeps its name in aria-label. The last tab is "More": pressing it while already on the More page
 *  closes it again, going back to where the person was (or to the first tab). */
export function BottomTabs({ tabs, label, className = 'max-w-3xl' }: { tabs: Tab[]; label: string; className?: string }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const more = tabs[tabs.length - 1]

  return (
    <nav
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      className={`fixed inset-x-0 bottom-0 z-40 mx-auto grid border-t bg-background pb-[max(env(safe-area-inset-bottom),0.25rem)] lg:hidden ${className}`}
    >
      {tabs.map(({ to, label: text, Icon, also }) => {
        const on = inPlace(pathname, to, also)
        return (
          <NavLink
            key={to}
            to={to}
            aria-label={text}
            onClick={(e) => {
              if (to !== more.to || pathname !== more.to) return
              e.preventDefault()
              if (canGoBack()) navigate(-1)
              else navigate(tabs[0].to)
            }}
            className={`tab-link flex min-h-16 min-w-0 items-center justify-center ${on ? 'text-[var(--nav-active)]' : 'text-muted-foreground'}`}
          >
            {() => (
              <span className={`grid h-9 w-14 place-items-center rounded-full transition-colors duration-[var(--dur-fast)] motion-reduce:transition-none ${on ? 'bg-foreground/10' : ''}`}>
                <Icon size={on ? 28 : 26} weight="fill" aria-hidden="true" />
              </span>
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}
