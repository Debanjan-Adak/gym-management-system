import type { Icon } from '@phosphor-icons/react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { inPlace } from './SideNav'

export type Tab = { to: string; label: string; Icon: Icon; also?: string[] }

/** True when the app has its own page to go back to (never leave the app). */
const canGoBack = () => (window.history.state?.idx ?? 0) > 0

/** The phone/tablet tab bar (icon with its name under it): hollow icons, filled and orange when selected.
 *  The last tab is "More": pressing it while already on the More page
 *  closes it again, going back to where the person was (or to the first tab). */
export function BottomTabs({ tabs, label, className = 'max-w-3xl' }: { tabs: Tab[]; label: string; className?: string }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const more = tabs[tabs.length - 1]
  const active = tabs.findIndex((t) => inPlace(pathname, t.to, t.also))

  return (
    <nav
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      className={`fixed inset-x-0 bottom-0 z-40 mx-auto grid border-t bg-background pb-[max(env(safe-area-inset-bottom),0.25rem)] lg:hidden ${className}`}
    >
      {/* A bar along the top edge that slides to the selected tab. */}
      <span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-[3px] rounded-full bg-[var(--nav-active)] transition-[transform,opacity] duration-[var(--dur-sheet)] ease-[var(--ease-out)] motion-reduce:transition-none" style={{ width: `${100 / tabs.length}%`, transform: `translateX(${Math.max(active, 0) * 100}%)`, opacity: active < 0 ? 0 : 1 }} />
      {tabs.map(({ to, label: text, Icon, also }) => {
        const on = inPlace(pathname, to, also)
        return (
          <NavLink
            key={to}
            to={to}
            onClick={(e) => {
              if (to !== more.to || pathname !== more.to) return
              e.preventDefault()
              if (canGoBack()) navigate(-1)
              else navigate(tabs[0].to)
            }}
            className={`tab-link flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 ${on ? 'text-[var(--nav-active)]' : 'text-muted-foreground'}`}
          >
            {() => (
              <>
                <Icon size={24} weight={on ? 'fill' : 'regular'} aria-hidden="true" />
                <span className={`max-w-full truncate text-[0.6875rem] leading-4 ${on ? 'font-bold' : 'font-medium'}`}>{text}</span>
              </>
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}
