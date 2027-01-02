import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Bell } from '@phosphor-icons/react'
import { Link, Outlet, useLocation, useNavigationType } from 'react-router'
import { useAuth } from '@/features/auth/AuthProvider'
import { gymIconUrl, useGymProfile } from '@/features/public/api'
import { useMyProfile, useNotifications } from '@/features/member/api'
import { BackRow } from './BackButton'
import { scrolledAt } from './navTrail'
import { BottomTabs, type Tab } from './BottomTabs'
import { GestureShell } from './GestureShell'
import { Avatar } from './ListCard'
import { MarkrBrand } from './MarkrBrand'
import { NotificationBell } from './NotificationBell'
import { PageAt } from './pager'
import { ScrollMarker } from './ScrollMarker'
import { SectionTabs, type Section } from './SectionTabs'
import { ShellContext } from './shell-context'
import { SideNav, type NavItem, type RailAction } from './SideNav'
import { useArriveTogether } from './useArriveTogether'
import { useStaleSince } from '@/lib/offline/stale'
import { useWide } from '@/lib/useWide'

// The frame every role lives in (member, trainer, front desk, owner): left rail on a PC, bottom tabs on a phone, the markr.
// mark, the way back, the page, the notification bell (in the header for owner and reception on a PC). A role passes its tabs and links; the frame is written once.

/** Lists whose items open in a window over them, at their own address. */
const OVER_LIST = /^(\/[^/]+\/(?:plans|services|equipment|complaints|registrations))\/./

/** A page opens at its top. Going back puts it where it was, waiting up to a second for a list to be long enough again; a window
 *  over its list moves nothing. */
function useOpenAtTop() {
  const { pathname } = useLocation()
  const type = useNavigationType()
  const list = OVER_LIST.exec(pathname)?.[1] ?? pathname
  const last = useRef(list)
  useLayoutEffect(() => {
    if (last.current === list) return
    last.current = list
    const y = type === 'POP' ? scrolledAt() : 0
    const put = () => window.scrollTo({ top: y, behavior: 'instant' })
    put()
    if (window.scrollY >= y - 1) return
    const grows = new ResizeObserver(() => { put(); if (window.scrollY >= y - 1) stop() })
    const stop = () => { grows.disconnect(); clearTimeout(late); window.removeEventListener('touchstart', stop); window.removeEventListener('wheel', stop) }
    const late = window.setTimeout(stop, 1000)
    window.addEventListener('touchstart', stop, { passive: true })
    window.addEventListener('wheel', stop, { passive: true })
    grows.observe(document.body)
    return stop
  }, [list, type])
}

/** Marks the page as scrolled, for the row at its top (index.css). On the element itself: a scroll must not redraw the page. */
function useStuckTop() {
  useEffect(() => {
    const check = () => document.querySelector('[data-page]')?.toggleAttribute('data-stuck', window.scrollY > 8)
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])
}

/** On a keyboard, / puts the cursor in the page's search box. */
function useSlashToSearch() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || document.getElementById('root')?.inert) return
      if ((e.target as Element).closest('input, textarea, select, [contenteditable]')) return
      const box = [...document.querySelectorAll<HTMLInputElement>('[data-page] input[type="search"]')].find((i) => i.offsetParent)
      if (!box) return
      e.preventDefault()
      box.focus()
      box.select()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}

export function AppShell({ label, notificationsTo, accountTo, tabs, rail, more, sections, narrow = false, pageStyle, pageClassName = '', children, railAction }: {
  /** Names the bottom bar for screen readers ("Owner"). */
  label: string
  notificationsTo: string
  /** The person's own page. Given, their picture sits beside the bell at the top of Home on a phone. */
  accountTo?: string
  tabs: Tab[]
  /** Rail links, without Notifications (added here for member and trainer, with its unread dot). */
  rail: NavItem[]
  more: NavItem[]
  sections?: Section[]
  /** Phones-and-tablets column: member screens are narrower than the staff ones. */
  narrow?: boolean
  pageStyle?: CSSProperties
  pageClassName?: string
  /** Extras that float over the page (assistant buttons, guides). */
  children?: ReactNode
  /** A row above More in the PC rail. On a phone: a floating button on Home, the top right corner everywhere else. */
  railAction?: RailAction
}) {
  useOpenAtTop()
  useStuckTop()
  useSlashToSearch()
  const aged = useStaleSince() !== null
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0
  const logo = gymIconUrl(gym)
  const me = useMyProfile().data
  const name = me?.full_name
  // On a PC the person's picture ends the top row, right of markr.; owner and reception have the bell there too, not in the rail.
  const headerActions = label === 'Owner' || label === 'Reception'
  // On a phone the bell and the person's picture sit on every main tab (the owner: Overview only, whose other tabs need the
  // room for their own tabs and buttons); pages under them keep the whole title row.
  const { pathname } = useLocation()
  const pageRef = useArriveTogether(pathname)
  const wide = useWide()
  /** The top right corner of a page on a phone. A swipe draws it for the neighbouring pages too. */
  const chrome = (at: string) => {
    const bell = (label === 'Owner' ? tabs.slice(0, 1) : tabs).some((t) => t.to === at)
    const corner = !!railAction && !bell
    // No picture on the page it would open.
    const picture = !!accountTo && accountTo !== at
    // What sits there; the title row (PageHead) keeps this much free. Capped in px: at large text the round buttons stay their
    // size, so the title keeps its room.
    const room = bell ? (picture ? '[--bell-room:min(7rem,112px)]' : '[--bell-room:min(3.5rem,56px)]') : corner ? '[--bell-room:min(3.5rem,56px)]' : '[--bell-room:0px]'
    return { bell, corner, picture, room }
  }
  const { bell, room } = chrome(pathname)
  const cornerOf = (at: string) => {
    const { bell, corner, picture } = chrome(at)
    if (!bell && !corner) return null
    return (
      // The top right corner stays in view with the title row. No height of its own, so it takes no room in the page.
      <div className="sticky top-[var(--title-top)] z-30 -mt-2 mb-2 flow-root h-0 lg:hidden">
        <div data-corner className="absolute right-0 top-1 flex gap-2 [[data-page]:has([data-selecting])_&]:hidden max-[399px]:[[data-page]:has([data-worded])_&]:hidden">
          {bell && <NotificationBell to={notificationsTo} unread={unread} />}
          {bell && picture && (
            <Link to={accountTo!} aria-label="Your account" className="kit-press relative grid size-12 place-items-center rounded-full [&>.avatar]:size-12">
              <Avatar name={name} path={me?.avatar_path} />
            </Link>
          )}
          {corner && (
            <button type="button" onClick={railAction!.onClick} aria-label={railAction!.name} className="kit-tone-ink kit-card kit-press relative grid size-12 place-items-center rounded-full">
              {railAction && <railAction.Icon size={24} weight="fill" className="text-accent" aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>
    )
  }
  const width = narrow ? 'max-w-md' : 'max-w-3xl'
  const mainStyle = { ...pageStyle, '--brand-room': `${headerActions ? 14.5 : 11}rem` } as CSSProperties
  const mainClass = (own: string) => `${pageClassName} relative outline-none mx-auto min-h-dvh ${width} px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] ${own} lg:max-w-none lg:px-8 lg:pb-16 lg:pt-4`
  /** A neighbouring bar page as a swipe shows it: the same frame around the same page, at its top. */
  const peek = (at: string) => (
    <div data-page data-aged={aged ? '' : undefined} style={mainStyle} className={mainClass(chrome(at).room)}>
      {cornerOf(at)}
      <ShellContext value={{ tabs, sections }}>
        <PageAt path={at} />
      </ShellContext>
    </div>
  )
  return (
    <GestureShell peek={peek}>
      {/* The first Tab on a page: past the menu, to the content. Seen only while it has focus. */}
      <a
        href="#main"
        onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:inline-flex focus:min-h-12 focus:items-center focus:rounded-full focus:bg-accent focus:px-4 focus:font-bold focus:text-accent-foreground"
      >
        Skip to content
      </a>
      <SideNav
        brand={gym?.gym_name ?? 'Gym'}
        logoUrl={logo}
        items={headerActions ? rail : [...rail, { to: notificationsTo, label: 'Notifications', Icon: Bell, badge: unread > 0 }]}
        more={more}
        action={railAction}
        none={headerActions && pathname === notificationsTo}
        onSignOut={signOut}
      />
      <div className="relative lg:ml-[var(--rail-room)]">
        <MarkrBrand>
          {(headerActions || accountTo) && (
            // The same gap as a page's own round buttons, so the two rows line up.
            <div className="flex items-center gap-2">
              {headerActions && <NotificationBell to={notificationsTo} unread={unread} inHeader on={pathname === notificationsTo} />}
              {/* Owner and reception: the last tab is their More (account) page. */}
              <Link to={headerActions || !accountTo ? tabs[tabs.length - 1].to : accountTo} aria-label="Your account" className="hidden size-12 place-items-center rounded-full lg:grid [&>.avatar]:size-12">
                <Avatar name={name} path={me?.avatar_path} />
              </Link>
            </div>
          )}
        </MarkrBrand>
        <main ref={pageRef} id="main" tabIndex={-1} data-page data-aged={aged ? '' : undefined} style={mainStyle} className={mainClass(room)}>
          {cornerOf(pathname)}
          <ShellContext value={{ tabs, sections }}>
            <BackRow tabs={tabs} />
            {/* On a phone the title comes first and PageHead draws these under it. */}
            {sections && wide && <SectionTabs sections={sections} top />}
            <Outlet />
          </ShellContext>
        </main>
      </div>
      {railAction && bell && (
        // Just above the tab bar (72px tall, 16px from the bottom), in the thumb's corner.
        <button type="button" data-fab onClick={railAction.onClick} aria-label={railAction.name} className="kit-press fixed bottom-[calc(max(env(safe-area-inset-bottom),min(1rem,16px))+min(5rem,80px))] right-[min(1rem,16px)] z-30 grid size-[min(3.5rem,56px)] place-items-center rounded-full bg-accent text-accent-foreground shadow-[0_8px_24px_rgb(0_0_0/0.5)] lg:hidden">
          <railAction.Icon size={28} weight="fill" aria-hidden="true" />
        </button>
      )}
      <BottomTabs tabs={tabs} label={label} className={narrow ? 'max-w-md' : undefined} />
      <ScrollMarker />
      {children}
    </GestureShell>
  )
}
