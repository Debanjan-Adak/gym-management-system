import { useEffect } from 'react'
import { useLocation } from 'react-router'
import type { Tab } from './BottomTabs'
import { inPlace } from './SideNav'

/**
 * BACK RULE. Back goes to the page right before this one, inside the group (bottom tab) the person is in:
 *  1. Each tab keeps its own trail of the pages visited in it (sessionStorage, so a reload keeps it).
 *     Opening a tab's own page resets that trail; arriving from a page of another tab starts a fresh trail,
 *     so the trail never holds pages from an earlier, unrelated visit.
 *  2. Back goes to the previous entry of that trail.
 *  3. A page opened from a page of another tab (Home -> Leaderboard) goes back to that page.
 *     With no previous entry at all (opened from a link, or after a reload on a new tab): one level up the URL,
 *     or the tab's own page when the page is only one level deep.
 *  4. Back never leaves the app, and tab pages themselves have no Back.
 *  5. The phone's own back (button or edge swipe) follows the same trail, not every page ever visited: from a tab page it goes
 *     Home, and from Home it leaves the app. On PC the browser's Back is left alone.
 *  6. On a phone the browser's own history is kept the same as the trail (settle), so the entry under a page is always the page
 *     Back opens. A phone draws a picture of that entry while you swipe back: any other page there is seen flashing by.
 * Pages that finish a form (save, delete, create) navigate with { replace: true } so Back never returns to the finished form.
 * The Back button and the swipe gesture both use backTarget(), so they always agree; onPop() makes the phone's back agree too.
 */

const KEY = 'markr.navTrail'
const MAX = 30
type Store = { last: string | null; /** The filters and tab of the last page (its ?query), so Back lands on the same view. */ search?: string; trails: Record<string, string[]>; from?: Record<string, string>; /** The pages in the browser's history, by their place in it. */ stack?: string[] }

let tabs: Tab[] = []
export const registerTabs = (t: Tab[]) => { tabs = t }

const read = (): Store => {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '') as Store } catch { return { last: null, trails: {} } }
}
const write = (s: Store) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: trail lives only until reload */ } }

/** The tab a page belongs to: the tab whose place holds it, else the last tab (More). */
const tabOf = (pathname: string): Tab | undefined =>
  tabs.find((t) => inPlace(pathname, t.to, t.also)) ?? tabs[tabs.length - 1]

const isTabRoot = (pathname: string) => tabs.some((t) => t.to === pathname)

/** On a phone, the page `step` places along the bottom bar from this one; undefined past its ends and on any page not in the bar. */
export const tabBeside = (pathname: string, step: number): string | undefined => {
  const at = tabs.findIndex((t) => t.to === pathname)
  return at < 0 || !onPhone() ? undefined : tabs[at + step]?.to
}

/** What a finished sideways swipe on a page outside the bar is: 1 to the left, -1 to the right, 0 no swipe. */
export function swipeStep({ dx, dy, ms }: { dx: number; dy: number; ms: number }): 1 | -1 | 0 {
  if (Math.abs(dx) < 80 || Math.abs(dx) <= Math.abs(dy) * 1.5 || ms > 600) return 0
  return dx < 0 ? 1 : -1
}

/** Which page a released strip of bar pages settles on, counted from the page on screen (1 the next, -1 the one before). `pos` is
 *  how far along the strip it stands, in pages; `flick` the direction of a quick release, 0 for a slow one, where the halfway point
 *  decides. `heading`: the finger caught a glide on its way there. A flick that way counts one page further, and while the strip
 *  still trails that page by more than one, a flick back counts one page less: every quick swipe counts. */
export function settleAt(pos: number, flick: 1 | -1 | 0, heading?: number): number {
  if (!flick) return Math.sign(pos) * Math.round(Math.abs(pos)) || 0
  if (heading !== undefined && (heading - pos) * -flick > 1) return heading + flick || 0
  if (flick > 0) return Math.max(Math.floor(pos) + 1, heading === undefined ? -Infinity : heading + 1) || 0
  return Math.min(Math.ceil(pos) - 1, heading === undefined ? Infinity : heading - 1) || 0
}

const pathOf = (to: string) => to.split('?')[0]

function record(pathname: string, search = '', replaced = false) {
  const tab = tabOf(pathname)
  if (!tab) return
  const s = read()
  // The same page again (a tab inside it, a reload): only its view changed.
  if (s.last === pathname) return write({ ...s, search })
  // Returning to the page the last one was opened from (Back, or the browser's own). It is not a new crossing: remembering the
  // page just left would make Back bounce between the two for ever. The trail that led here is still good.
  const cameFrom = s.last ? s.from?.[s.last] : undefined
  if (cameFrom && pathOf(cameFrom) === pathname) {
    const old = s.trails[tab.to] ?? []
    const at = old.lastIndexOf(pathname)
    return write({ ...s, last: pathname, search, trails: { ...s.trails, [tab.to]: at >= 0 ? old.slice(0, at + 1) : [pathname] } })
  }
  const prevTab = s.last ? tabOf(s.last) : undefined
  let trail = s.trails[tab.to] ?? []
  // The page before was swapped for this one (a finished form): Back must not open it again.
  if (replaced && trail.at(-1) === s.last) trail = trail.slice(0, -1)
  if (isTabRoot(pathname) || !prevTab || prevTab.to !== tab.to) trail = [pathname]
  else {
    const at = trail.lastIndexOf(pathname)
    trail = at >= 0 ? trail.slice(0, at + 1) : [...trail, pathname].slice(-MAX)
  }
  // Opened from a page of another tab: remember it, so Back returns there instead of the tab this page is filed under.
  const crossed = !isTabRoot(pathname) && !!s.last && !!prevTab && prevTab.to !== tab.to
  const { [pathname]: _old, ...rest } = s.from ?? {}
  const from = crossed && s.last ? { ...rest, [pathname]: s.last + (s.search ?? '') } : rest
  write({ ...s, last: pathname, search, trails: { ...s.trails, [tab.to]: trail }, from })
}

/** Where Back goes from this page, or null when there is no Back (tab pages). */
export function backTarget(pathname: string): string | null {
  const tab = tabOf(pathname)
  if (!tab || isTabRoot(pathname)) return null
  const trail = read().trails[tab.to] ?? []
  const at = trail.lastIndexOf(pathname)
  if (at > 0) return trail[at - 1]
  const origin = read().from?.[pathname]
  if (origin && origin !== pathname) return origin
  const parts = pathname.split('/').filter(Boolean)
  return parts.length > 2 ? `/${parts.slice(0, -1).join('/')}` : tab.to
}

/** Where the phone's back goes from a page: its trail, then Home from a tab page. Home stays Home. */
export const phoneBack = (pathname: string): string => backTarget(pathname) ?? tabs[0].to

/** The page on screen and its place in the browser's history (React Router counts it in history.state.idx). */
let here: { pathname: string; idx: number } | null = null
/** On the way down to the first history entry, so that the next back from Home leaves the app. */
let rewinding = false
/** A settle() is on its way: the address and state to put on the entry it lands on. */
let settling: { state: object; url: string; idx: number } | null = null

const onPhone = () => !matchMedia('(min-width: 1024px)').matches

/** Runs before the router reads the address: when the browser's history would open a page from an earlier visit, the entry is
 *  rewritten to the page Back should open, so the wrong one is never drawn. */
function onPop() {
  if (settling) {
    const { state, url, idx } = settling
    settling = null
    history.replaceState({ ...state, idx }, '', url)
    if (here) here = { ...here, idx }
    return
  }
  const idx = (history.state as { idx?: number } | null)?.idx
  if (!here || idx === undefined || !onPhone()) return
  const put = (to: string) => history.replaceState({ usr: null, key: Math.random().toString(36).slice(2, 10), idx }, '', to)
  const home = tabs[0].to
  if (!rewinding) {
    // Forward, or a window closing on the same page: nothing to correct.
    if (idx >= here.idx || location.pathname === here.pathname) return
    const to = phoneBack(here.pathname)
    if (pathOf(to) !== location.pathname) put(to)
    if (to !== home) return
  } else if (location.pathname !== home) put(home)
  rewinding = idx > 0
  if (rewinding) history.go(-idx)
}

/** Moves the page on screen down onto the entry above the one Back should open, when other pages lie between them. The page
 *  itself is not drawn again: the entry it lands on gets its address, state and key before the router looks. */
function settle(pathname: string, stack: string[], idx: number) {
  const home = tabs[0].to
  const state = history.state as { idx?: number; overlay?: boolean } | null
  if (!onPhone() || settling || rewinding || state?.overlay || idx < 1) return
  const at = pathname === home ? -1 : stack.slice(0, idx).map((e) => pathOf(e ?? '')).lastIndexOf(pathOf(phoneBack(pathname)))
  if (pathname !== home && at < 0) return
  if (at + 1 >= idx) return
  settling = { state: { ...state }, url: location.pathname + location.search + location.hash, idx: at + 1 }
  write({ ...read(), stack: [...stack.slice(0, at + 1), pathname] })
  history.go(at + 1 - idx)
}

/** Opens the page Back goes to. On a phone by going back when that page is the one under this (so the history does not grow). */
export function goBack(pathname: string, navigate: (to: string | number) => unknown) {
  const to = backTarget(pathname)
  if (!to) return
  const idx = (history.state as { idx?: number } | null)?.idx ?? 0
  const under = read().stack?.[idx - 1]
  void navigate(onPhone() && idx > 0 && under && pathOf(under) === pathOf(to) ? -1 : to)
}

/** How far each page in the history was scrolled, by its place in it. */
const scrolled: number[] = []
const place = () => (history.state as { idx?: number } | null)?.idx ?? 0
export const scrolledAt = () => scrolled[place()] ?? 0

/** Call before the router is made: listeners on the window run in the order they were added, and this one has to be first. */
export function followTrailOnBack() {
  // The browser would move the page to where the entry underneath was scrolled; AppShell puts a page back in its place itself.
  history.scrollRestoration = 'manual'
  window.addEventListener('scroll', () => { scrolled[place()] = window.scrollY }, { passive: true })
  window.addEventListener('popstate', onPop)
}

/** Records every page the person visits into its tab's trail. Mounted once per role layout (by BackButton). */
export function useNavTrail(t: Tab[]) {
  registerTabs(t)
  const { pathname, search, key } = useLocation()
  useEffect(() => {
    const idx = (history.state as { idx?: number } | null)?.idx
    record(pathname, search, idx !== undefined && here?.idx === idx && here.pathname !== pathname)
    here = { pathname, idx: idx ?? 0 }
    if (idx === undefined) return
    const s = read()
    const stack = (s.stack ?? []).slice(0, idx)
    stack[idx] = pathname
    write({ ...s, stack })
    settle(pathname, stack, idx)
  }, [pathname, search, key])
  useEffect(() => () => { here = null }, [])
}
