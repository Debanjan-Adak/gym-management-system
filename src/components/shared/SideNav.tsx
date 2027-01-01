import { List, SignOut, type Icon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { usePresence } from '@/lib/usePresence'
import { countBadge } from './styles'

/** `tone`: a colour token for the icon in the More menu, so the pages of one group share a colour. */
export type NavItem = { to: string; label: string; Icon: Icon; badge?: boolean; /** Things waiting there. Hidden at 0. */ count?: number; tone?: string; /** Its heading in the More menu. */ group?: string; /** Other pages that belong to this place (a sub page of it): the place stays selected on them. */ also?: string[] }

export type RailAction = { label: string; /** Its full name for screen readers. */ name: string; Icon: Icon; onClick: () => void }

/** True on the item's own page, its sub pages, and the pages it lists in `also`. */
export const inPlace = (pathname: string, to: string, also: string[] = []) =>
  [to, ...also].some((p) => pathname === p || pathname.startsWith(`${p}/`))

// The PC navigation: a pane down the left edge, always the same width, icon and name on every row. The page
// keeps a fixed gutter beside it and uses all the width that is left. The selected page's pill slides between rows.
// Phones never see it: it is hidden below the lg breakpoint and the bottom tab bar is used instead.

const label = 'whitespace-nowrap text-base'

const row =
  'relative z-10 flex h-12 w-full items-center gap-4 overflow-hidden rounded-lg px-3 text-left transition-colors duration-[var(--dur-press)] motion-reduce:transition-none'
const rowHover = 'hover:bg-foreground/10'

function RailLink({ to, label: text, Icon, badge, count, on }: NavItem & { on: boolean }) {
  return (
    <NavLink to={to} className={`rail-link ${row} ${rowHover}`} aria-label={count ? `${text}, ${count} waiting` : text}>
      {() => (
        <>
          <span className="relative shrink-0">
            <Icon size={26} weight={on ? 'fill' : 'regular'} className={`rail-icon ${on ? 'text-accent-foreground' : ''}`} aria-hidden="true" />
            {badge && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-accent ring-2 ring-background" aria-hidden="true" />}
          </span>
          <span className={`${label} ${on ? 'font-bold text-accent-foreground' : ''}`}>{text}</span>
          {!!count && <span aria-hidden="true" className={`${countBadge} ml-auto ${on ? '!bg-black !text-white' : ''}`}>{count}</span>}
        </>
      )}
    </NavLink>
  )
}

export function SideNav({
  brand, logoUrl, items, more, action, none, onSignOut,
}: { /** On a page reached from the top row (the bell), so no rail row is lit. */ none?: boolean; brand: string; logoUrl?: string | null; items: NavItem[]; more: NavItem[]; /** A row above More that opens something over the page. */ action?: RailAction; onSignOut: () => void }) {
  // The menu belongs to the page it was opened on. Leaving that page forgets it, so coming back never reopens it.
  const { pathname } = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  if (openOn !== null && openOn !== pathname) setOpenOn(null)
  const open = openOn === pathname
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenOn((prev) => ((typeof v === 'function' ? v(prev === pathname) : v) ? pathname : null))
  const ref = useRef<HTMLElement>(null)
  // A page the rail does not list keeps the row it was opened from: the last one, or More (-1) when picked in its menu.
  const own = items.findIndex((i) => inPlace(pathname, i.to, i.also))
  const [held, setHeld] = useState(-1)
  if (own >= 0 && own !== held) setHeld(own)
  const active = none ? -1 : own >= 0 ? own : held
  const onMore = !none && active < 0
  // What waits inside the closed menu.
  const hidden = more.reduce((sum, i) => sum + (i.count ?? 0), 0)
  const groups = [...new Set(more.map((i) => i.group ?? ''))].map((title) => ({ title, items: more.filter((i) => (i.group ?? '') === title) }))
  const { mounted, closing } = usePresence(open, '--dur-menu-out')

  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpenOn(null)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpenOn(null)
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <nav
      ref={ref}
      aria-label="Main"
      className="group fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r bg-background px-3 pb-4 pt-6 lg:flex"
    >
      {/* The gym's logo and name, always shown. */}
      <div className="mb-6 flex h-12 items-center gap-3 px-3" aria-label={brand} role="img">
        {logoUrl && <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-full object-cover" />}
        <span className="min-w-0 truncate font-heading text-xl font-black leading-none">{brand}</span>
      </div>

      <ul className="relative flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden">
        {/* One pill that slides to the selected page (48px row + 4px gap = 52px a step); hidden while More is the selected row. */}
        <li aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-full bg-accent transition-[transform,opacity] duration-[var(--dur-press)] ease-[var(--ease-in-out)] motion-reduce:transition-none" style={{ transform: `translateY(${Math.max(active, 0) * 52}px)`, opacity: active < 0 ? 0 : 1 }} />
        {items.map((i, n) => (
          <li key={i.to}>
            <RailLink {...i} on={n === active} />
          </li>
        ))}
      </ul>

      {action && (
        <button type="button" onClick={action.onClick} aria-label={action.name} className={`${row} mt-2 !rounded-full ${rowHover}`}>
          <action.Icon size={26} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />
          <span className={label}>{action.label}</span>
        </button>
      )}
      <div className={`relative ${action ? 'mt-1' : 'mt-2'}`}>
        {mounted && (
          // Up from the More row it belongs to. It never grows past the window.
          <div
            role="menu"
            aria-label="More"
            data-closing={closing || undefined}
            inert={closing}
            className={`menu-in absolute bottom-full left-0 z-20 mb-2 max-h-[calc(100dvh-6rem)] origin-bottom-left overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-4 shadow-[0_8px_32px_rgb(0_0_0/0.6)] ${groups.length > 1 ? 'w-[520px]' : 'w-[264px]'}`}
          >
            <div className={groups.length > 1 ? 'columns-2 gap-4' : ''}>
              {groups.map((g) => (
                <div key={g.title} role="group" aria-label={g.title || undefined} className="mb-4 break-inside-avoid">
                  {g.title && <p aria-hidden="true" className="px-3 pb-1 text-base font-extrabold">{g.title}</p>}
                  {g.items.map(({ to, label: text, Icon, tone, count, also }) => {
                    const here = inPlace(pathname, to, also)
                    return (
                      <NavLink key={to} to={to} role="menuitem" onClick={() => { setOpenOn(null); setHeld(-1) }} className={`flex h-11 items-center gap-3 rounded-full px-3 text-base ${here ? 'bg-accent font-bold text-accent-foreground' : rowHover}`}>
                        <Icon size={24} weight="fill" aria-hidden="true" className="shrink-0" style={tone && !here ? { color: `var(${tone})` } : undefined} />
                        <span className="truncate">{text}</span>
                        {!!count && <span className={`${countBadge} ml-auto`}>{count}<span className="sr-only"> waiting</span></span>}
                      </NavLink>
                    )
                  })}
                </div>
              ))}
            </div>
            <button type="button" role="menuitem" onClick={onSignOut} className="flex h-11 w-full items-center gap-3 rounded-full px-3 text-left text-base font-bold text-[var(--danger)] hover:bg-[var(--danger)]/15">
              <SignOut size={24} weight="fill" className="shrink-0" aria-hidden="true" />
              Log out
            </button>
          </div>
        )}
        <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`${row} !rounded-full ${onMore ? 'bg-accent text-accent-foreground' : rowHover}`} aria-label={hidden ? `More, ${hidden} waiting` : 'More'}>
          <List size={26} weight="regular" className="shrink-0" aria-hidden="true" />
          <span className={`${label} ${open || onMore ? 'font-bold' : ''}`}>More</span>
          {!!hidden && <span className={`${countBadge} ml-auto ${onMore ? '!bg-black !text-white' : ''}`}>{hidden}</span>}
        </button>
      </div>
    </nav>
  )
}
