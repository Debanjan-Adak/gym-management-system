import type { Icon } from '@phosphor-icons/react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { inPlace } from './SideNav'

export type Tab = { to: string; label: string; Icon: Icon; also?: string[] }

/** True when the app has its own page to go back to (never leave the app). */
const canGoBack = () => (window.history.state?.idx ?? 0) > 0

/** The phone/tablet tab bar: one floating dark pill, only as wide as its round icon buttons (no text); the selected one
 *  sits on a sliding accent circle. The last tab is "More": pressing it while already on the More page
 *  closes it again, going back to where the person was (or to the first tab). */
export function BottomTabs({ tabs, label, className = 'max-w-3xl' }: { tabs: Tab[]; label: string; className?: string }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const more = tabs[tabs.length - 1]
  const active = tabs.findIndex((t) => inPlace(pathname, t.to, t.also))

  return (
    <nav
      aria-label={label}
      className={`fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),1rem)] z-40 mx-auto lg:hidden ${className}`}
    >
      <div style={{ gridTemplateColumns: `repeat(${tabs.length}, 3rem)` }} className="relative mx-auto grid w-fit gap-1 rounded-full border border-white/10 bg-[var(--tabs-bg)] p-2 shadow-[0_8px_24px_rgb(0_0_0/0.5)]">
        {/* The filled circle slides to the selected tab (transform only): one step is a 48px button and the 4px gap. */}
        <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 size-12 rounded-full bg-[var(--accent)] transition-[transform,opacity] duration-[var(--dur-move)] ease-[var(--ease-in-out)] motion-reduce:transition-none" style={{ transform: `translateX(${Math.max(active, 0) * 3.25}rem)`, opacity: active < 0 ? 0 : 1 }} />
      {tabs.map(({ to, label: text, Icon }, i) => {
        // Only the tab the circle sits on is selected: a page can match two tabs (Billing pages are also listed under More).
        const on = i === active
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
            aria-label={text}
            className="tab-link relative grid h-12 min-w-0 place-items-center"
          >
            {() => (
              <span className={`relative grid size-12 place-items-center rounded-full transition-colors duration-[var(--dur-sheet)] motion-reduce:transition-none ${on ? 'text-accent-foreground' : 'text-[var(--tabs-fg)]'}`}>
                <Icon size={24} weight={on ? 'fill' : 'regular'} aria-hidden="true" />
              </span>
            )}
          </NavLink>
        )
      })}
      </div>
    </nav>
  )
}
