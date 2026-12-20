import { List, SignOut, type Icon } from '@phosphor-icons/react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'

/** `tone`: a colour token for the icon chip in the More menu, so the pages of one group share a colour. */
export type NavItem = { to: string; label: string; Icon: Icon; badge?: boolean; tone?: string; /** Other pages that belong to this place (a sub page of it): the place stays selected on them. */ also?: string[] }

/** True on the item's own page, its sub pages, and the pages it lists in `also`. */
export const inPlace = (pathname: string, to: string, also: string[] = []) =>
  [to, ...also].some((p) => pathname === p || pathname.startsWith(`${p}/`))

// The PC navigation: a slim icon rail down the left edge that opens ONLY while the pointer is over it, to show what each icon
// is, the way Instagram's web app does. At rest it is always collapsed. It overlays the page (the page keeps a fixed 72px gutter), so nothing shifts.
// Phones never see it: it is hidden below the lg breakpoint and the bottom tab bar is used instead.

const label =
  'whitespace-nowrap text-base opacity-0 -translate-x-1 transition-[opacity,transform] duration-[var(--dur-fast)] delay-75 motion-reduce:transition-none ' +
  'group-hover:translate-x-0 group-hover:opacity-100 ' +
  'group-data-[open=true]:translate-x-0 group-data-[open=true]:opacity-100'

const row =
  'flex h-12 w-full items-center gap-4 overflow-hidden rounded-lg px-3 text-left transition-colors duration-[var(--dur-press)] hover:bg-foreground/10 motion-reduce:transition-none'

function RailLink({ to, label: text, Icon, badge, also }: NavItem) {
  const { pathname } = useLocation()
  const on = inPlace(pathname, to, also)
  return (
    <NavLink to={to} className={`group/item ${row}`} aria-label={text}>
      {() => (
        <>
          <span className="relative shrink-0">
            <Icon size={26} weight={on ? 'fill' : 'regular'} className={`${on ? 'text-[var(--nav-active)] ' : ''}transition-transform duration-[var(--dur-press)] group-hover/item:scale-105 motion-reduce:transition-none`} aria-hidden="true" />
            {badge && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-accent ring-2 ring-background" aria-hidden="true" />}
          </span>
          <span className={`${label} ${on ? 'font-bold' : ''}`}>{text}</span>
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
      className="group fixed inset-y-0 left-0 z-40 hidden w-[72px] flex-col border-r bg-background px-3 pb-4 pt-6 transition-[width] duration-[var(--dur-fast)] ease-[var(--ease)] hover:w-[244px] motion-reduce:transition-none lg:flex"
    >
      {/* The gym's logo, centred in the rail; without a logo, the first letter, then the full name. */}
      {logoUrl ? (
        <div className="mb-6 flex h-12 items-center justify-center overflow-hidden" aria-label={brand} role="img">
          <img src={logoUrl} alt="" className="size-12 shrink-0 object-contain" />
        </div>
      ) : (
        <div className="relative mb-6 h-12 overflow-hidden px-3" aria-label={brand} role="img">
          <span className="absolute inset-y-0 left-3 flex items-center font-heading text-3xl font-black leading-none transition-opacity duration-[var(--dur-press)] group-hover:opacity-0">
            {brand.charAt(0)}
          </span>
          <span className="absolute inset-y-0 left-3 flex items-center whitespace-nowrap font-heading text-2xl font-black leading-none opacity-0 transition-opacity duration-[var(--dur-fast)] delay-75 group-hover:opacity-100">
            {brand}
          </span>
        </div>
      )}

      <ul className="flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden">
        {items.map((i) => (
          <li key={i.to}>
            <RailLink {...i} />
          </li>
        ))}
      </ul>

      <div className="relative mt-2">
        {open && (
          // Long lists (the owner has ~18 pages) go into two columns and never grow past the window; they scroll if needed.
          <div
            role="menu"
            aria-label="More"
            className={`absolute bottom-full left-0 mb-2 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-2xl border bg-card p-2 shadow-[0_8px_32px_rgb(0_0_0/0.45)] ${columns ? 'grid w-[460px] grid-cols-2 gap-x-1' : 'w-[264px]'}`}
          >
            {more.map(({ to, label: text, Icon, tone }, n) => (
              <Fragment key={to}>
              {n > 0 && tone !== more[n - 1].tone && <div className="my-1 border-t" />}
              <NavLink to={to} role="menuitem" onClick={() => setOpenOn(null)} className={`flex items-center gap-3 rounded-lg px-3 text-sm hover:bg-foreground/10 ${more.length > 8 ? 'h-10' : 'h-12'}`}>
                {tone ? (
                  <span className="grid size-7 shrink-0 place-items-center rounded-full text-[var(--occ-fg)]" style={{ backgroundColor: `var(${tone})` }}>
                    <Icon size={16} weight="regular" aria-hidden="true" />
                  </span>
                ) : (
                  <Icon size={20} weight="regular" aria-hidden="true" className="shrink-0" />
                )}
                <span className="truncate">{text}</span>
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
        <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={row} aria-label="More">
          <List size={26} weight="regular" className="shrink-0" aria-hidden="true" />
          <span className={`${label} ${open ? 'font-bold' : ''}`}>More</span>
        </button>
      </div>
    </nav>
  )
}
