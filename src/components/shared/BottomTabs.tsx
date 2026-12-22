import type { Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { inPlace, type RailAction } from './SideNav'

export type Tab = { to: string; label: string; Icon: Icon; also?: string[]; /** Things waiting there. Hidden at 0. */ count?: number }

/** True when the app has its own page to go back to (never leave the app). */
const canGoBack = () => (window.history.state?.idx ?? 0) > 0

/** The phone/tablet tab bar: one floating dark pill, only as wide as its round icon buttons (no text); the selected one
 *  sits on a sliding accent circle. The last tab is "More": pressing it while already on the More page
 *  closes it again, going back to where the person was (or to the first tab). */
export function BottomTabs({ tabs, label, className = 'max-w-3xl', action }: { tabs: Tab[]; label: string; className?: string; /** A last button that opens something over the page instead of going somewhere. */ action?: RailAction }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const more = tabs[tabs.length - 1]
  // A page that belongs to no tab keeps the tab it was opened from; opened on its own, it is under More.
  const own = tabs.findIndex((t) => inPlace(pathname, t.to, t === more ? undefined : t.also))
  const [held, setHeld] = useState(tabs.length - 1)
  if (own >= 0 && own !== held) setHeld(own)
  const active = own >= 0 ? own : held

  return (
    <nav
      aria-label={label}
      className={`fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),1rem)] z-40 mx-auto lg:hidden ${className}`}
    >
      <div style={{ gridTemplateColumns: `repeat(${tabs.length + (action ? 1 : 0)}, var(--tab))` }} className="[--tab:3.5rem] max-[350px]:[--tab:3rem] relative mx-auto grid w-fit gap-1 rounded-full border border-white/10 bg-[var(--tabs-bg)] p-2 shadow-[0_8px_24px_rgb(0_0_0/0.5)]">
        {/* The filled circle slides to the selected tab (transform only): one step is a button (56px, 48px on the narrowest phones) and the 4px gap. */}
        <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 size-[var(--tab)] rounded-full bg-[var(--accent)] transition-transform duration-[var(--dur-move)] ease-[var(--ease-in-out)] motion-reduce:transition-none" style={{ transform: `translateX(calc(${active} * (var(--tab) + 0.25rem)))` }} />
      {tabs.map(({ to, label: text, Icon, count }, i) => {
        // Only the tab the circle sits on is selected.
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
            aria-label={count ? `${text}, ${count} waiting` : text}
            className="tab-link relative grid h-[var(--tab)] min-w-0 place-items-center"
          >
            {() => (
              <span className={`relative grid size-[var(--tab)] place-items-center rounded-full transition-colors duration-[var(--dur-sheet)] motion-reduce:transition-none ${on ? 'text-accent-foreground' : 'text-[var(--tabs-fg)]'}`}>
                <Icon size={28} weight={on ? 'fill' : 'regular'} aria-hidden="true" />
                {!!count && <span aria-hidden="true" className={`absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ${on ? 'bg-black text-white' : 'bg-accent text-accent-foreground'}`}>{count > 9 ? '9+' : count}</span>}
              </span>
            )}
          </NavLink>
        )
      })}
      {action && (
        <button type="button" onClick={action.onClick} aria-label={action.name} className="kit-press grid size-[var(--tab)] place-items-center rounded-full text-accent">
          <action.Icon size={28} weight="fill" aria-hidden="true" />
        </button>
      )}
      </div>
    </nav>
  )
}
