import { List, SignOut, type Icon } from '@phosphor-icons/react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { countBadge } from './styles'

/** `tone`: a colour token for the icon in the More menu, so the pages of one group share a colour. */
export type NavItem = { to: string; label: string; Icon: Icon; badge?: boolean; /** Things waiting there. Hidden at 0. */ count?: number; tone?: string; /** Other pages that belong to this place (a sub page of it): the place stays selected on them. */ also?: string[] }

/** True on the item's own page, its sub pages, and the pages it lists in `also`. */
export const inPlace = (pathname: string, to: string, also: string[] = []) =>
  [to, ...also].some((p) => pathname === p || pathname.startsWith(`${p}/`))

// The PC navigation: a pane down the left edge, always the same width, icon and name on every row. The page
// keeps a fixed gutter beside it and uses all the width that is left. The selected page's pill slides between rows.
// Phones never see it: it is hidden below the lg breakpoint and the bottom tab bar is used instead.

const label = 'whitespace-nowrap text-base'

const row =
  'relative z-10 flex h-12 w-full items-center gap-4 overflow-hidden rounded-lg px-3 text-left transition-colors duration-[var(--dur-press)] hover:bg-foreground/10 motion-reduce:transition-none'

function RailLink({ to, label: text, Icon, badge, count, on }: NavItem & { on: boolean }) {
  return (
    <NavLink to={to} className={`group/item ${row}`} aria-label={count ? `${text}, ${count} waiting` : text}>
      {() => (
        <>
          <span className="relative shrink-0">
            <Icon size={26} weight={on ? 'fill' : 'regular'} className={`${on ? 'text-accent-foreground ' : ''}transition-transform duration-[var(--dur-press)] group-hover/item:scale-105 motion-reduce:transition-none`} aria-hidden="true" />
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
  brand, logoUrl, items, more, onSignOut,
}: { brand: string; logoUrl?: string | null; items: NavItem[]; more: NavItem[]; onSignOut: () => void }) {
  // The menu belongs to the page it was opened on. Leaving that page forgets it, so coming back never reopens it.
  const { pathname } = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  if (openOn !== null && openOn !== pathname) setOpenOn(null)
  const open = openOn === pathname
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenOn((prev) => ((typeof v === 'function' ? v(prev === pathname) : v) ? pathname : null))
  const ref = useRef<HTMLElement>(null)
  // Colour-grouped menus stack in one column so each colour stays together; long plain ones use two.
  // A page the rail does not list keeps the row it was opened from: the last one, or More (-1) when picked in its menu.
  const own = items.findIndex((i) => inPlace(pathname, i.to, i.also))
  const [held, setHeld] = useState(-1)
  if (own >= 0 && own !== held) setHeld(own)
  const active = own >= 0 ? own : held
  const columns = more.length > 8 && !more.some((i) => i.tone)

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
        {logoUrl && <img src={logoUrl} alt="" className="size-10 shrink-0 object-contain" />}
        <span className="min-w-0 truncate font-heading text-xl font-black leading-none">{brand}</span>
      </div>

      <ul className="relative flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden">
        {/* One pill that slides to the selected page (48px row + 4px gap = 52px a step); hidden while More is the selected row. */}
        <li aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-full bg-accent transition-[transform,opacity] duration-[var(--dur-move)] ease-[var(--ease-in-out)] motion-reduce:transition-none" style={{ transform: `translateY(${Math.max(active, 0) * 52}px)`, opacity: active < 0 ? 0 : 1 }} />
        {items.map((i, n) => (
          <li key={i.to}>
            <RailLink {...i} on={n === active} />
          </li>
        ))}
      </ul>

      <div className="relative mt-2">
        {open && (
          // Long lists (the owner has ~18 pages) go into two columns and never grow past the window; they scroll if needed.
          <div
            role="menu"
            aria-label="More"
            className={`absolute bottom-full left-0 z-20 mb-2 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 opacity-100 shadow-[0_8px_32px_rgb(0_0_0/0.6)] ${columns ? 'grid w-[460px] grid-cols-2 gap-x-1' : 'w-[264px]'}`}
          >
            {more.map(({ to, label: text, Icon, tone, count }, n) => (
              <Fragment key={to}>
              {n > 0 && tone !== more[n - 1].tone && <div className="my-1 border-t" />}
              <NavLink to={to} role="menuitem" onClick={() => { setOpenOn(null); setHeld(-1) }} className={`flex items-center gap-3 rounded-lg px-3 text-sm hover:bg-foreground/10 ${more.length > 8 ? 'h-10' : 'h-12'}`}>
                <Icon size={20} weight="fill" aria-hidden="true" className="shrink-0" style={tone ? { color: `var(${tone})` } : undefined} />
                <span className="truncate">{text}</span>
                {!!count && <span className={`${countBadge} ml-auto`}>{count}<span className="sr-only"> waiting</span></span>}
              </NavLink>
              </Fragment>
            ))}
            <div className="col-span-2 my-1 border-t" />
            <button type="button" role="menuitem" onClick={onSignOut} className="col-span-2 flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-foreground/10">
              <SignOut size={22} weight="regular" aria-hidden="true" />
              Log out
            </button>
          </div>
        )}
        <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`${row} !rounded-full ${active < 0 ? 'bg-accent text-accent-foreground hover:bg-accent' : ''}`} aria-label="More">
          <List size={26} weight="regular" className="shrink-0" aria-hidden="true" />
          <span className={`${label} ${open || active < 0 ? 'font-bold' : ''}`}>More</span>
        </button>
      </div>
    </nav>
  )
}
