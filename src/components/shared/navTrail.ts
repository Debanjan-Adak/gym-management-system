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
 * Pages that finish a form (save, delete, create) navigate with { replace: true } so Back never returns to the finished form.
 * The Back button and the swipe gesture both use backTarget(), so they always agree; onPop() makes the phone's back agree too.
 */

const KEY = 'markr.navTrail'
const MAX = 30
type Store = { last: string | null; /** The filters and tab of the last page (its ?query), so Back lands on the same view. */ search?: string; trails: Record<string, string[]>; from?: Record<string, string> }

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

const pathOf = (to: string) => to.split('?')[0]

function record(pathname: string, search = '') {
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
  if (isTabRoot(pathname) || !prevTab || prevTab.to !== tab.to) trail = [pathname]
  else {
    const at = trail.lastIndexOf(pathname)
    trail = at >= 0 ? trail.slice(0, at + 1) : [...trail, pathname].slice(-MAX)
  }
  // Opened from a page of another tab: remember it, so Back returns there instead of the tab this page is filed under.
  const crossed = !isTabRoot(pathname) && !!s.last && !!prevTab && prevTab.to !== tab.to
  const { [pathname]: _old, ...rest } = s.from ?? {}
  const from = crossed && s.last ? { ...rest, [pathname]: s.last + (s.search ?? '') } : rest
  write({ last: pathname, search, trails: { ...s.trails, [tab.to]: trail }, from })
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

/** Runs before the router reads the address: when the browser's history would open a page from an earlier visit, the entry is
 *  rewritten to the page Back should open, so the wrong one is never drawn. */
function onPop() {
  const idx = (history.state as { idx?: number } | null)?.idx
  if (!here || idx === undefined || matchMedia('(min-width: 1024px)').matches) return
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

/** Call before the router is made: listeners on the window run in the order they were added, and this one has to be first. */
export const followTrailOnBack = () => window.addEventListener('popstate', onPop)

/** Records every page the person visits into its tab's trail. Mounted once per role layout (by BackButton). */
export function useNavTrail(t: Tab[]) {
  registerTabs(t)
  const { pathname, search, key } = useLocation()
  useEffect(() => {
    record(pathname, search)
    here = { pathname, idx: (history.state as { idx?: number } | null)?.idx ?? 0 }
  }, [pathname, search, key])
  useEffect(() => () => { here = null }, [])
}
