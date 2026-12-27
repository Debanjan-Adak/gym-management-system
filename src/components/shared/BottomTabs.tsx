import type { Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { inPlace } from './SideNav'

export type Tab = { to: string; label: string; Icon: Icon; also?: string[]; /** Things waiting there. Hidden at 0. */ count?: number }

/** The glass along the bottom of the screen, from the middle of the tab bar down (.scroll-edge in index.css). */
function ScrollEdge() {
  return (
    <div aria-hidden="true" className="scroll-edge pointer-events-none fixed inset-x-0 z-[15] lg:hidden">
      <i /><i /><i /><i />
    </div>
  )
}

/** The phone/tablet tab bar: one floating pill of near-black smoked glass, only as wide as its round icon buttons (no text); the selected one
 *  sits on a sliding accent circle. Pressing the tab you are already on
 *  stays there and goes back to the top. Under its lower half the page blurs a little (ScrollEdge). */
export function BottomTabs({ tabs, label, className = 'max-w-3xl' }: { tabs: Tab[]; label: string; className?: string }) {
  const { pathname } = useLocation()
  const more = tabs[tabs.length - 1]
  // A page that belongs to no tab keeps the tab it was opened from; opened on its own, it is under More.
  const own = tabs.findIndex((t) => inPlace(pathname, t.to, t === more ? undefined : t.also))
  const [held, setHeld] = useState(tabs.length - 1)
  if (own >= 0 && own !== held) setHeld(own)
  const active = own >= 0 ? own : held

  return (
    <>
    {/* Under the bar (z-40) and the Ask button (z-30), above what scrolls in the page. */}
    <ScrollEdge />
    <nav
      aria-label={label}
      className={`fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),1rem)] z-40 mx-auto lg:hidden ${className}`}
    >
      <div style={{ gridTemplateColumns: `repeat(${tabs.length}, var(--tab))` }} className="[--tab:3.5rem] max-[350px]:[--tab:3rem] relative mx-auto grid w-fit gap-1 rounded-full tab-glass p-2">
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
              if (pathname !== to) return
              e.preventDefault()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            aria-label={count ? `${text}, ${count} waiting` : text}
            className="tab-link relative grid h-[var(--tab)] min-w-0 place-items-center"
          >
            {() => (
              <span className={`relative grid size-[var(--tab)] place-items-center rounded-full transition-colors duration-[var(--dur-sheet)] motion-reduce:transition-none ${on ? 'text-accent-foreground' : 'text-[var(--tabs-fg)]'}`}>
                <Icon size={28} weight={on ? 'fill' : 'regular'} aria-hidden="true" />
                {!!count && <span key={count} aria-hidden="true" className={`kit-bubble absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ${on ? 'bg-black text-white' : 'bg-accent text-accent-foreground'}`}>{count > 9 ? '9+' : count}</span>}
              </span>
            )}
          </NavLink>
        )
      })}
      </div>
    </nav>
    </>
  )
}
